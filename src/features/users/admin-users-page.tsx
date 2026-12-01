"use client";

import { Select } from "@/components/ui/select";

import { Activity, Edit3, Plus, Power, PowerOff, Search, Trash2, UserCheck, Users } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import {
  createUser,
  deactivateUser,
  deleteManagedUser,
  reactivateStudent,
  reactivateTeacher,
  updateUser,
} from "@/actions/admin-users";
import {
  DeactivateDialog,
  DeleteUserDialog,
  ReactivateDialog,
  UserFormDialog,
  type UserDialogState,
} from "@/features/users/admin-user-dialogs";
import { cn } from "@/lib/cn";
import type { ServerResult } from "@/types/server-result";
import type { EffectiveUserStatus, ManagedUserRole, PlatformUser, PlatformUserInput, UserUsageSummary } from "@/types/user-management";
import { getEffectiveUserStatus, getRemainingDays } from "@/utils/user-activation";

type SortKey = "name" | "role" | "status" | "specialty" | "expiration";

interface AdminUsersPageProps {
  readonly banks: readonly { readonly id: string; readonly name: string }[];
  readonly specialties: readonly { readonly id: string; readonly name: string; readonly slug: string }[];
  readonly initialUsers: readonly PlatformUser[];
  readonly initialError?: string | undefined;
  readonly usage: readonly UserUsageSummary[];
  readonly initialRole: "all" | ManagedUserRole;
}

export function AdminUsersPage({ initialUsers, initialError, usage, initialRole, banks, specialties }: AdminUsersPageProps) {
  const router = useRouter();
  const [users, setUsers] = useState(initialUsers);
  const [previousUsers, setPreviousUsers] = useState(initialUsers);
  // RSC refreshes must replace confirmed data without closing an open editor.
  if (previousUsers !== initialUsers) { setPreviousUsers(initialUsers); setUsers(initialUsers); }
  const [search, setSearch] = useState("");
  const roleFilter = initialRole;
  const [statusFilter, setStatusFilter] = useState<"all" | EffectiveUserStatus>("all");
  const [specialtyFilter, setSpecialtyFilter] = useState("all");
  const specialtyNames = useMemo(() => new Map(specialties.map(s => [s.id, s.name])), [specialties]);
  const specialtyOptions: readonly (readonly [string, string])[] = [
    ["all", "All specialties"], ...specialties.map(s => [s.id, s.name] as const), ["unassigned", "Unassigned"],
  ];
  const [sort, setSort] = useState<SortKey>("name");
  const [dialog, setDialog] = useState<UserDialogState | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<PlatformUser | null>(null);
  const [reactivateTarget, setReactivateTarget] = useState<PlatformUser | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PlatformUser | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [pageError, setPageError] = useState(initialError ?? null);
  const usageByUser = useMemo(() => new Map(usage.map(item => [item.studentId, item])), [usage]);

  const rows = useMemo(() => users.map((user) => ({
    user,
    effectiveStatus: getEffectiveUserStatus(user),
  })).filter((row) => {
    const query = search.trim().toLocaleLowerCase();
    return (!query
      || row.user.fullName.toLocaleLowerCase().includes(query)
      || row.user.email.toLocaleLowerCase().includes(query))
      && (roleFilter === "all" || row.user.role === roleFilter)
      && (statusFilter === "all" || row.effectiveStatus === statusFilter)
      && (specialtyFilter === "all" ||
          (row.user.role === "student" && (specialtyFilter === "unassigned"
            ? row.user.specialtyId === null : row.user.specialtyId === specialtyFilter)));
  }).sort((a, b) => {
    if (sort === "name") return a.user.fullName.localeCompare(b.user.fullName);
    if (sort === "role") return a.user.role.localeCompare(b.user.role);
    if (sort === "status") return a.effectiveStatus.localeCompare(b.effectiveStatus);
    if (sort === "specialty") return (specialtyNames.get(a.user.specialtyId ?? "") ?? "Unassigned")
      .localeCompare(specialtyNames.get(b.user.specialtyId ?? "") ?? "Unassigned");
    return (a.user.expirationDate ?? "9999-12-31").localeCompare(b.user.expirationDate ?? "9999-12-31");
  }), [roleFilter, search, sort, statusFilter, specialtyFilter, specialtyNames, users]);

  const stats = useMemo(() => ({
    total: users.length,
    students: users.filter((user) => user.role === "student" && isEffectivelyActive(user)).length,
    teachers: users.filter((user) => user.role === "teacher" && isEffectivelyActive(user)).length,
    inactive: users.filter((user) => ["inactive", "expired"].includes(getEffectiveUserStatus(user))).length,
    expiring: users.filter((user) => getEffectiveUserStatus(user) === "expiring-soon").length,
  }), [users]);

  const summaryCards: readonly { readonly label: string; readonly value: number; readonly icon: LucideIcon }[] = [
    { label: "Total users", value: stats.total, icon: Users },
    { label: "Active students", value: stats.students, icon: UserCheck },
    { label: "Active teachers", value: stats.teachers, icon: UserCheck },
    { label: "Inactive users", value: stats.inactive, icon: PowerOff },
    { label: "Expiring soon", value: stats.expiring, icon: Activity },
  ];

  function clearFeedback(): void {
    setSuccess(null);
    setPageError(null);
  }

  function replaceUser(user: PlatformUser): void {
    setUsers((current) => current.some((item) => item.id === user.id)
      ? current.map((item) => item.id === user.id ? user : item)
      : [user, ...current]);
  }

  async function saveUser(input: PlatformUserInput): Promise<ServerResult<PlatformUser>> {
    clearFeedback();
    const result = dialog?.mode === "edit"
      ? await updateUser({ ...input, userId: dialog.user.id })
      : await createUser(input);

    if (result.ok) {
      replaceUser(result.data);
      setSuccess(`${result.data.fullName} ${dialog?.mode === "edit" ? "updated" : "invited"} successfully.`);
      setDialog(null);
    }
    return result;
  }

  async function confirmDeactivation(): Promise<ServerResult<PlatformUser>> {
    if (!deactivateTarget) return unavailableResult();
    clearFeedback();
    const result = await deactivateUser({ userId: deactivateTarget.id });
    if (result.ok) {
      replaceUser(result.data);
      setSuccess(`${result.data.fullName} was deactivated.`);
      setDeactivateTarget(null);
    }
    return result;
  }

  async function confirmReactivation(months: number): Promise<ServerResult<PlatformUser>> {
    if (!reactivateTarget) return unavailableResult();
    clearFeedback();
    const result = reactivateTarget.role === "student"
      ? await reactivateStudent({ userId: reactivateTarget.id })
      : await reactivateTeacher({ userId: reactivateTarget.id, activationMonths: months });
    if (result.ok) {
      replaceUser(result.data);
      setSuccess(`${result.data.fullName} was reactivated with a new activation period.`);
      setReactivateTarget(null);
    }
    return result;
  }

  async function confirmDelete(email: string): Promise<ServerResult<null>> {
    if (!deleteTarget) return unavailableResult();
    clearFeedback();
    const result = await deleteManagedUser({ userId: deleteTarget.id, confirmEmail: email });
    if (result.ok) {
      setUsers(current => current.filter(user => user.id !== deleteTarget.id));
      setSuccess(`Deleted unused account ${deleteTarget.fullName}. No study or financial records were erased.`);
      setDeleteTarget(null);
      router.refresh();
    }
    return result;
  }

  return (
    <div className="min-w-0">
      <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-teal-700">Account administration</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">Users</h1>
          <p className="mt-2 text-sm text-slate-500">Manage real student and teacher accounts, invitations, and activation periods.</p>
        </div>
        <button type="button" onClick={() => { clearFeedback(); setDialog({ mode: "add" }); }} className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 py-3 text-sm font-semibold text-white">
          <Plus className="size-4" />Add User
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {summaryCards.map(({ label, value, icon: Icon }) => (
          <article key={label} className="lhcc-card-stack rounded-2xl border bg-white p-5 shadow-sm sm:p-6">
            <div className="flex items-center justify-between">
              <div><p className="text-sm text-slate-500">{label}</p><p className="mt-2 text-2xl font-semibold text-slate-950">{value}</p></div>
              <span className="grid size-10 place-items-center rounded-xl bg-teal-50 text-teal-700"><Icon className="size-5" /></span>
            </div>
          </article>
        ))}
      </div>

      {success && <div role="status" className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">{success}</div>}
      {pageError && <div role="alert" className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">{pageError}</div>}

      <section className="mt-6 min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
        <div className="grid min-w-0 gap-3 border-b border-slate-200 p-4 sm:grid-cols-2 sm:p-5 xl:grid-cols-5 dark:border-slate-700">
          <label className="grid min-w-0 gap-1.5"><span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Search users</span><span className="relative block"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden="true" /><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Name or email" className="h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-slate-50 pr-3 pl-9 text-base text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-white sm:text-sm" /></span></label>
          <Filter value={roleFilter} onChange={(value) => {
            const nextRole = value === "student" || value === "teacher" ? value : "all";
            router.replace(nextRole === "all" ? "/admin/users" : `/admin/users?role=${nextRole.toUpperCase()}`, { scroll: false });
          }} options={[["all", "All roles"], ["student", "Students"], ["teacher", "Teachers"]]} label="Role" />
          <Filter value={statusFilter} onChange={(value) => setStatusFilter(value as "all" | EffectiveUserStatus)} options={[["all", "All statuses"], ["active", "Active"], ["inactive", "Inactive"], ["expired", "Expired"], ["expiring-soon", "Expiring soon"]]} label="Status" />
          <Filter value={specialtyFilter} onChange={setSpecialtyFilter} options={specialtyOptions} label="Specialty" />
          <Filter value={sort} onChange={(value) => setSort(value as SortKey)} options={[["name", "Sort: Name"], ["role", "Sort: Role"], ["status", "Sort: Status"], ["specialty", "Sort: Specialty"], ["expiration", "Sort: Expiration"]]} label="Sort by" />
        </div>

        {rows.length === 0 ? (
          <div className="px-6 py-16 text-center"><Users className="mx-auto size-9 text-slate-400" /><h2 className="mt-4 font-semibold text-slate-900">{pageError ? "Users could not be loaded." : roleFilter === "student" ? "No students match the selected filters." : "No users found."}</h2></div>
        ) : (
          <>
            <div className="grid gap-3 p-3 sm:grid-cols-2 sm:p-4 lg:hidden" aria-label="Users, mobile cards">
              {rows.map(row => <article key={row.user.id} className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1"><h2 className="break-words font-semibold text-slate-950 dark:text-slate-50">{row.user.fullName}</h2><p className="mt-1 break-all text-sm text-slate-600 dark:text-slate-300">{row.user.email}</p></div>
                  <StatusBadge status={row.effectiveStatus} />
                </div>
                <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-3 border-t border-slate-200 pt-4 text-sm dark:border-slate-700">
                  <div><dt className="text-xs text-slate-500 dark:text-slate-400">Role</dt><dd className="mt-1"><RoleBadge role={row.user.role} /></dd></div>
                  <div><dt className="text-xs text-slate-500 dark:text-slate-400">Specialty</dt><dd className="mt-1 font-semibold text-slate-900 dark:text-slate-100">{specialtyLabel(row.user, specialtyNames)}</dd></div>
                  <div><dt className="text-xs text-slate-500 dark:text-slate-400">Activation</dt><dd className="mt-1 text-slate-700 dark:text-slate-200">{formatDate(row.user.activationStartDate)}</dd></div>
                  <div><dt className="text-xs text-slate-500 dark:text-slate-400">Expiration</dt><dd className="mt-1 text-slate-700 dark:text-slate-200">{formatDate(row.user.expirationDate)}</dd></div>
                  <div><dt className="text-xs text-slate-500 dark:text-slate-400">Remaining</dt><dd className="mt-1 text-slate-700 dark:text-slate-200">{remainingLabel(row.user, row.effectiveStatus)}</dd></div>
                  <div><dt className="text-xs text-slate-500 dark:text-slate-400">Activity</dt><dd className="mt-1"><UsageSummary usage={usageByUser.get(row.user.id)} /></dd></div>
                </dl>
                <div className="mt-4 border-t border-slate-200 pt-3 dark:border-slate-700"><Actions row={row} usage={usageByUser.get(row.user.id)} onEdit={() => setDialog({ mode: "edit", user: row.user })} onActivate={() => setReactivateTarget(row.user)} onDeactivate={() => setDeactivateTarget(row.user)} onDelete={() => setDeleteTarget(row.user)} /></div>
              </article>)}
            </div>
            <div className="table-scroll-region hidden lg:block" role="region" aria-label="Users table, scroll horizontally for actions" tabIndex={0}><table className="w-full min-w-[1710px] border-collapse text-left text-sm align-middle"><caption className="sr-only">Student and teacher account management</caption><thead className="bg-slate-50 text-xs text-slate-500"><tr>{["User", "Email", "Role", "Specialty", "Status", "Activation", "Expiration", "Remaining", "Usage", "Actions"].map((heading, index) => <th scope="col" key={heading} className={cn("whitespace-nowrap px-4 py-3.5 align-middle font-semibold", index === 0 && "sticky left-0 z-20 w-[200px] min-w-[200px] bg-slate-50")}>{heading}</th>)}</tr></thead><tbody>{rows.map((row) => <UserTableRow key={row.user.id} row={row} specialty={specialtyLabel(row.user, specialtyNames)} usage={usageByUser.get(row.user.id)} onEdit={() => setDialog({ mode: "edit", user: row.user })} onActivate={() => setReactivateTarget(row.user)} onDeactivate={() => setDeactivateTarget(row.user)} onDelete={() => setDeleteTarget(row.user)} />)}</tbody></table></div>
          </>
        )}
      </section>

      {dialog && <UserFormDialog state={dialog} users={users} banks={banks} onCancel={() => setDialog(null)} onSave={saveUser} />}
      {deactivateTarget && <DeactivateDialog user={deactivateTarget} onCancel={() => setDeactivateTarget(null)} onConfirm={confirmDeactivation} />}
      {reactivateTarget && <ReactivateDialog user={reactivateTarget} onCancel={() => setReactivateTarget(null)} onConfirm={confirmReactivation} />}
      {deleteTarget && <DeleteUserDialog user={deleteTarget} onCancel={() => setDeleteTarget(null)} onConfirm={confirmDelete} />}
    </div>
  );
}

interface UserRowData { readonly user: PlatformUser; readonly effectiveStatus: EffectiveUserStatus }
interface RowActions { readonly row: UserRowData; readonly usage?: UserUsageSummary | undefined; readonly onEdit: () => void; readonly onActivate: () => void; readonly onDeactivate: () => void }

function UserTableRow(props: RowActions) {
  const { row } = props;
  return <tr className="users-table-row group border-t bg-white hover:bg-slate-50 aria-selected:bg-teal-50"><td className="users-sticky-cell sticky left-0 z-10 w-[200px] min-w-[200px] max-w-[200px] bg-white px-5 py-4 font-semibold whitespace-normal break-normal text-slate-900 group-hover:bg-slate-50 group-aria-selected:bg-teal-50">{row.user.fullName}</td><td className="min-w-64 whitespace-nowrap px-5 py-4 text-slate-600" title={row.user.email}>{row.user.email}</td><td className="whitespace-nowrap px-5 py-4"><RoleBadge role={row.user.role} /></td><td className="whitespace-nowrap px-5 py-4"><StatusBadge status={row.effectiveStatus} /></td><td className="whitespace-nowrap px-5 py-4 text-slate-600">{formatDate(row.user.activationStartDate)}</td><td className="whitespace-nowrap px-5 py-4 text-slate-600">{formatDate(row.user.expirationDate)}</td><td className="whitespace-nowrap px-5 py-4 text-slate-600">{remainingLabel(row.user, row.effectiveStatus)}</td><td className="min-w-[180px] whitespace-nowrap px-5 py-4"><UsageSummary usage={props.usage} /></td><td className="min-w-[240px] px-5 py-4"><Actions {...props} /></td></tr>;
}

function RoleBadge({ role }: { readonly role: ManagedUserRole }) { return <span className="rounded-full bg-sky-50 px-2.5 py-1 text-xs font-semibold capitalize text-sky-700">{role}</span>; }
function StatusBadge({ status }: { readonly status: EffectiveUserStatus }) { const labels = { active: "Active", inactive: "Inactive", expired: "Expired", "expiring-soon": "Expires Soon" }; return <span className={cn("rounded-full px-2.5 py-1 text-xs font-semibold", status === "active" ? "bg-emerald-50 text-emerald-700" : status === "expiring-soon" ? "bg-amber-50 text-amber-800" : "bg-rose-50 text-rose-700")}>{labels[status]}</span>; }
function UsageSummary({ usage }: { readonly usage?: UserUsageSummary | undefined }) { return <div className="text-xs leading-5 text-slate-500"><p className="font-medium text-slate-700">{usage ? `${usage.questionsAnswered} answers · ${usage.accuracy}%` : "No activity"}</p><p>{usage ? `${usage.attemptsCount} attempts` : "No attempts recorded"}</p></div>; }

function Actions(props: RowActions) {
  const active = props.row.effectiveStatus === "active" || props.row.effectiveStatus === "expiring-soon";
  const portalLabel = props.row.user.role === "student" ? "Open Student Portal" : "Open Teacher Portal";
  return <div className="flex flex-wrap items-center justify-end gap-1.5">{active ? <button type="button" onClick={props.onDeactivate} className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg border p-2 text-rose-700" aria-label={`Deactivate ${props.row.user.fullName}`} title="Deactivate"><PowerOff className="size-4" /></button> : <button type="button" onClick={props.onActivate} className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg border p-2 text-emerald-700" aria-label={`Reactivate ${props.row.user.fullName}`} title="Reactivate"><Power className="size-4" /></button>}<button type="button" onClick={props.onEdit} className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg border p-2 text-slate-600" aria-label={`Edit ${props.row.user.fullName}`} title="Edit"><Edit3 className="size-4" /></button>{props.row.user.role === "student" && <Link href={`/admin/users/${props.row.user.id}/specialty` as import("next").Route} className="inline-flex min-h-11 items-center rounded-xl border px-3 text-xs font-semibold text-teal-700" title="Assign student specialty">Specialty</Link>}
{props.row.user.role === "student" && <Link href={`/admin/users/${props.row.user.id}/activity`} className="grid size-11 place-items-center rounded-xl border text-teal-700" aria-label={`View activity for ${props.row.user.fullName}`} title="View activity"><Activity className="size-4" /></Link>}<Link prefetch={false} href={`/admin/view-as/${props.row.user.role}/${props.row.user.id}` as import("next").Route} className="mt-1 ml-auto inline-flex rounded-xl bg-teal-700 px-3 py-2.5 text-xs font-semibold whitespace-nowrap text-white" aria-label={`${portalLabel} for ${props.row.user.fullName}`}>{portalLabel}</Link></div>;
}

function Filter({ value, options, label, onChange }: { readonly value: string; readonly options: readonly (readonly [string, string])[]; readonly label: string; readonly onChange: (value: string) => void }) { return <label><span className="sr-only">{label}</span><Select value={value} onChange={(event) => onChange(event.target.value)} className="h-10 w-full rounded-xl border bg-slate-50 px-3 text-sm">{options.map(([optionValue, optionLabel]) => <option key={optionValue} value={optionValue}>{optionLabel}</option>)}</Select></label>; }
function isEffectivelyActive(user: PlatformUser): boolean { return ["active", "expiring-soon"].includes(getEffectiveUserStatus(user)); }
function remainingLabel(user: PlatformUser, status: EffectiveUserStatus): string { if (status === "expired") return "Expired"; if (status === "inactive") return "Inactive"; if (user.role === "student") return "No account expiration"; if (!user.expirationDate) return "Not configured"; const days = getRemainingDays(user.expirationDate); return `${days} ${days === 1 ? "day" : "days"}`; }
function formatDate(value: string | null): string { if (!value) return "Not configured"; return new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(new Date(value.includes("T") ? value : `${value}T00:00:00`)); }
function unavailableResult(): ServerResult<never> { return { ok: false, error: { code: "NOT_FOUND", message: "The selected user is no longer available." } }; }
