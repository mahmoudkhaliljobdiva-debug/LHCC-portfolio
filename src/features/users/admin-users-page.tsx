"use client";

import { ModalPanel } from "@/components/ui/modal-panel";
import { AdminFilterSelect } from "@/features/users/admin-filter-select";

import { Activity, Columns3, Edit3, Plus, Power, PowerOff, Search, Trash2, UserCheck, Users } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import {
  createUser,
  deactivateUser,
  deleteManagedUser,
  reactivateStudent,
  reactivateTeacher,
  resetManagedUserPassword,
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
import { ManageUserColumnsDialog } from "@/features/users/manage-user-columns-dialog";
import {
  DEFAULT_USER_COLUMNS,
  USER_COLUMN_DEFINITIONS,
  USER_COLUMN_SETTINGS_KEY,
  normalizeUserColumns,
  visibleUserColumns,
  type UserColumnId,
  type UserColumnSetting,
} from "@/features/users/user-column-settings";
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
  const [resetTarget, setResetTarget] = useState<PlatformUser | null>(null);
  const [resetPending, setResetPending] = useState(false);
  const [resetError, setResetError] = useState("");
  const [resetEmail, setResetEmail] = useState("");
  const [resetPassword, setResetPassword] = useState("");
  const [resetConfirmation, setResetConfirmation] = useState("");
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<PlatformUser | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [pageError, setPageError] = useState(initialError ?? null);
  const [columnSettings, setColumnSettings] = useState<readonly UserColumnSetting[]>(DEFAULT_USER_COLUMNS);
  const [manageColumnsOpen, setManageColumnsOpen] = useState(false);
  // Load after hydration, keeping the server-rendered default deterministic.
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(USER_COLUMN_SETTINGS_KEY);
      if (saved) setColumnSettings(normalizeUserColumns(JSON.parse(saved) as unknown));
    } catch {
      // Corrupt/blocked storage must never hide the user table.
      setColumnSettings([...DEFAULT_USER_COLUMNS]);
    }
  }, []);

  const tableColumns = useMemo(() => visibleUserColumns(columnSettings), [columnSettings]);
  const tableMinWidth = tableColumns.reduce((total, id) => total
    + (USER_COLUMN_DEFINITIONS.find(column => column.id === id)?.minWidth ?? 120), 0);
  const mobileColumns = tableColumns.filter(id => id !== "user" && id !== "email" && id !== "status" && id !== "actions");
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

  function clearResetFields() {
    setResetEmail("");
    setResetPassword("");
    setResetConfirmation("");
    setShowResetPassword(false);
    setResetError("");
  }

  function closeReset() {
    clearResetFields();
    setResetTarget(null);
  }

  function openReset(user: PlatformUser) {
    clearResetFields();
    setResetTarget(user);
  }

  async function confirmReset(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!resetTarget || resetPending) return;
    if (resetEmail.trim().toLowerCase() !== resetTarget.email.toLowerCase() || resetPassword.length < 12 || new TextEncoder().encode(resetPassword).length > 72 || resetPassword !== resetConfirmation) {
      setResetError("Confirm the correct email and enter matching passwords of 12–72 bytes.");
      return;
    }
    setResetPending(true);
    setResetError("");
    clearFeedback();
    try {
      const result = await resetManagedUserPassword({ userId: resetTarget.id, confirmEmail: resetEmail.trim(), password: resetPassword, confirmPassword: resetConfirmation });
      if (!result.ok) { setResetError(result.error.message); return; }
      setSuccess(`Password updated for ${resetTarget.email}. Share the temporary password securely and ask the user to replace it.`);
      closeReset();
    } catch {
      setResetError("Unable to confirm the request. Please try again later.");
    } finally {
      setResetPending(false);
    }
  }

  function saveColumnSettings(next: readonly UserColumnSetting[]) {
    const safe = normalizeUserColumns(next);
    setColumnSettings(safe);
    setManageColumnsOpen(false);
    try {
      window.localStorage.setItem(USER_COLUMN_SETTINGS_KEY, JSON.stringify(safe));
    } catch {
      setPageError("Column changes are active for this page, but browser storage is unavailable. They may reset on refresh.");
    }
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
          <article key={label} className="lhcc-card-stack rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900 sm:p-6">
            <div className="flex items-center justify-between">
              <div><p className="text-sm text-slate-500 dark:text-slate-300">{label}</p><p className="mt-2 text-2xl font-semibold text-slate-950 dark:text-slate-50">{value}</p></div>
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

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3.5 dark:border-slate-700 sm:px-5">
          <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
            {rows.length} matching {rows.length === 1 ? "user" : "users"} · {tableColumns.length} visible columns
          </p>
          <button type="button" onClick={() => setManageColumnsOpen(true)}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 shadow-sm transition-colors hover:border-teal-500 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700">
            <Columns3 className="size-4" aria-hidden="true" />Manage Columns
          </button>
        </div>

        {rows.length === 0 ? (
          <div className="px-6 py-16 text-center"><Users className="mx-auto size-9 text-slate-400" /><h2 className="mt-4 font-semibold text-slate-900">{pageError ? "Users could not be loaded." : roleFilter === "student" ? "No students match the selected filters." : "No users found."}</h2></div>
        ) : (
          <>
            <div className="grid gap-3 p-3 sm:grid-cols-2 sm:p-4 lg:hidden" aria-label="Users, mobile cards">
              {rows.map(row => {
                const actions: RowActions = {
                  row, usage: usageByUser.get(row.user.id),
                  onEdit: () => setDialog({ mode: "edit", user: row.user }),
                  onActivate: () => setReactivateTarget(row.user),
                  onDeactivate: () => setDeactivateTarget(row.user),
                  onDelete: () => setDeleteTarget(row.user),
                  onReset: () => openReset(row.user),
                };
                const specialty = specialtyLabel(row.user, specialtyNames);
                return <article key={row.user.id} className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <h2 className="break-words font-semibold text-slate-950 dark:text-slate-50">{row.user.fullName}</h2>
                      {tableColumns.includes("email") && <p className="mt-1 break-all text-sm text-slate-600 dark:text-slate-300">{row.user.email}</p>}
                    </div>
                    {tableColumns.includes("status") && <StatusBadge status={row.effectiveStatus} />}
                  </div>
                  {mobileColumns.length > 0 && <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-3 border-t border-slate-200 pt-4 text-sm dark:border-slate-700">
                    {mobileColumns.map(id => {
                      const column = USER_COLUMN_DEFINITIONS.find(item => item.id === id);
                      return <div key={id} className="min-w-0">
                        <dt className="text-xs text-slate-500 dark:text-slate-400">{column?.label}</dt>
                        <dd className="mt-1 break-words text-slate-800 dark:text-slate-100">
                          <UserColumnValue id={id} specialty={specialty} {...actions} />
                        </dd>
                      </div>;
                    })}
                  </dl>}
                  <div className="mt-4 border-t border-slate-200 pt-3 dark:border-slate-700"><Actions {...actions} /></div>
                </article>;
              })}
            </div>
            <div className="table-scroll-region hidden lg:block" role="region" aria-label="Users table, scroll horizontally for actions" tabIndex={0}>
              <table className="w-full border-collapse text-left text-sm align-middle" style={{ minWidth: Math.max(720, tableMinWidth) }}>
                <caption className="sr-only">Student and teacher account management, with saved column visibility and order</caption>
                <thead className="bg-slate-50 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  <tr>{tableColumns.map((id, index) => {
                    const column = USER_COLUMN_DEFINITIONS.find(item => item.id === id);
                    return <th scope="col" key={id} style={{ minWidth: column?.minWidth }}
                      className={cn("whitespace-nowrap px-4 py-3.5 align-middle font-semibold",
                        id === "user" && index === 0 && "sticky left-0 z-20 bg-slate-50 dark:bg-slate-800")}>
                      {column?.label}
                    </th>;
                  })}</tr>
                </thead>
                <tbody>{rows.map(row => <UserTableRow key={row.user.id} columns={tableColumns}
                  row={row} specialty={specialtyLabel(row.user, specialtyNames)}
                  usage={usageByUser.get(row.user.id)}
                  onEdit={() => setDialog({ mode: "edit", user: row.user })}
                  onActivate={() => setReactivateTarget(row.user)}
                  onDeactivate={() => setDeactivateTarget(row.user)}
                  onDelete={() => setDeleteTarget(row.user)} onReset={() => openReset(row.user)} />)}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {manageColumnsOpen && <ManageUserColumnsDialog current={columnSettings} onSave={saveColumnSettings} onCancel={() => setManageColumnsOpen(false)} />}
      {dialog && <UserFormDialog state={dialog} users={users} banks={banks} onCancel={() => setDialog(null)} onSave={saveUser} />}
      {deactivateTarget && <DeactivateDialog user={deactivateTarget} onCancel={() => setDeactivateTarget(null)} onConfirm={confirmDeactivation} />}
      {reactivateTarget && <ReactivateDialog user={reactivateTarget} onCancel={() => setReactivateTarget(null)} onConfirm={confirmReactivation} />}
      {resetTarget && <ModalPanel labelledBy="reset-password-title" onCancel={closeReset} busy={resetPending}>
        <form onSubmit={confirmReset} className="w-full max-w-md rounded-2xl bg-white p-6 text-slate-900 shadow-2xl dark:bg-slate-900 dark:text-slate-100">
          <h2 id="reset-password-title" className="text-lg font-semibold">Reset Password</h2>
          <p className="mt-3 break-words text-sm text-slate-600 dark:text-slate-300">Set a new temporary password for <strong>{resetTarget.email}</strong>. Share it privately with the account owner and ask them to replace it. No email is sent automatically.</p>
          {resetError && <p role="alert" className="mt-4 text-sm text-rose-700 dark:text-rose-300">{resetError}</p>}
          <label className="mt-5 grid gap-2 text-sm font-semibold">Confirm account email
            <input type="email" required autoComplete="off" value={resetEmail} disabled={resetPending} onChange={event => setResetEmail(event.target.value)} className="h-11 rounded-xl border bg-transparent px-3" />
          </label>
          <label className="mt-4 grid gap-2 text-sm font-semibold">New password
            <input type={showResetPassword ? "text" : "password"} required minLength={12} maxLength={72} autoComplete="new-password" spellCheck={false} value={resetPassword} disabled={resetPending} onChange={event => setResetPassword(event.target.value)} className="h-11 rounded-xl border bg-transparent px-3" />
          </label>
          <label className="mt-4 grid gap-2 text-sm font-semibold">Confirm new password
            <input type={showResetPassword ? "text" : "password"} required minLength={12} maxLength={72} autoComplete="new-password" spellCheck={false} value={resetConfirmation} disabled={resetPending} onChange={event => setResetConfirmation(event.target.value)} className="h-11 rounded-xl border bg-transparent px-3" />
          </label>
          <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={showResetPassword} disabled={resetPending} onChange={event => setShowResetPassword(event.target.checked)} />Show password</label>
          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">Use a unique password with at least 12 characters and no more than 72 UTF-8 bytes.</p>
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <button type="button" disabled={resetPending} onClick={closeReset} className="rounded-xl border px-4 py-2.5 text-sm font-semibold disabled:opacity-50">Cancel</button>
            <button type="submit" disabled={resetPending || resetEmail.trim().toLowerCase() !== resetTarget.email.toLowerCase() || resetPassword.length < 12 || resetPassword !== resetConfirmation} className="rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{resetPending ? "Saving…" : "Change password"}</button>
          </div>
        </form>
      </ModalPanel>}
      {deleteTarget && <DeleteUserDialog user={deleteTarget} onCancel={() => setDeleteTarget(null)} onConfirm={confirmDelete} />}
    </div>
  );
}

interface UserRowData { readonly user: PlatformUser; readonly effectiveStatus: EffectiveUserStatus }
interface RowActions {
  readonly row: UserRowData;
  readonly usage?: UserUsageSummary | undefined;
  readonly onEdit: () => void;
  readonly onActivate: () => void;
  readonly onDeactivate: () => void;
  readonly onDelete: () => void;
  readonly onReset: () => void;
}

function UserTableRow(props: RowActions & { readonly specialty: string; readonly columns: readonly UserColumnId[] }) {
  const { row, specialty, columns } = props;
  const cell = "whitespace-nowrap px-4 py-3.5 align-middle";
  return <tr className="users-table-row group border-t border-slate-200 bg-white transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800">
    {columns.map((id, index) => {
      const definition = USER_COLUMN_DEFINITIONS.find(column => column.id === id);
      if (id === "user") return <th key={id} scope="row" style={{ minWidth: definition?.minWidth }}
        className={cn("users-sticky-cell w-[200px] max-w-[220px] bg-white px-4 py-3.5 text-left align-middle font-semibold break-words text-slate-950 group-hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-50 dark:group-hover:bg-slate-800",
          index === 0 && "sticky left-0 z-10")}>
        {row.user.fullName}
      </th>;
      return <td key={id} style={{ minWidth: definition?.minWidth }}
        className={cn(cell, id === "actions" && "whitespace-normal", id === "email" && "max-w-[285px]")}>
        <UserColumnValue {...props} id={id} />
      </td>;
    })}
  </tr>;
}

function UserColumnValue(props: RowActions & { readonly id: UserColumnId; readonly specialty: string }) {
  const { id, row, usage, specialty } = props;
  switch (id) {
    case "user": return row.user.fullName;
    case "email": return <span className="block max-w-[270px] truncate text-slate-600 dark:text-slate-300" title={row.user.email}>{row.user.email}</span>;
    case "role": return <RoleBadge role={row.user.role} />;
    case "specialty": return <span className="text-slate-800 dark:text-slate-100">{specialty}</span>;
    case "status": return <StatusBadge status={row.effectiveStatus} />;
    case "activation": return <span className="text-slate-600 dark:text-slate-300">{formatDate(row.user.activationStartDate)}</span>;
    case "expiration": return <span className="text-slate-600 dark:text-slate-300">{formatDate(row.user.expirationDate)}</span>;
    case "remaining": return <span className="text-slate-600 dark:text-slate-300">{remainingLabel(row.user, row.effectiveStatus)}</span>;
    case "usage": return <UsageSummary usage={usage} />;
    case "actions": return <Actions {...props} />;
  }
}

function RoleBadge({ role }: { readonly role: ManagedUserRole }) { return <span className="rounded-full bg-sky-50 px-2.5 py-1 text-xs font-semibold capitalize text-sky-700 dark:bg-sky-950 dark:text-sky-200">{role}</span>; }
function StatusBadge({ status }: { readonly status: EffectiveUserStatus }) { const labels = { active: "Active", inactive: "Inactive", expired: "Expired", "expiring-soon": "Expires Soon" }; return <span className={cn("rounded-full px-2.5 py-1 text-xs font-semibold", status === "active" ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-200" : status === "expiring-soon" ? "bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-200" : "bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-200")}>{labels[status]}</span>; }
function UsageSummary({ usage }: { readonly usage?: UserUsageSummary | undefined }) { return <div className="text-xs leading-5 text-slate-500 dark:text-slate-400"><p className="font-medium text-slate-700 dark:text-slate-200">{usage ? `${usage.questionsAnswered} answers · ${usage.accuracy}%` : "No activity"}</p><p>{usage ? `${usage.attemptsCount} attempts` : "No attempts recorded"}</p></div>; }

function Actions(props: RowActions) {
  const active = props.row.effectiveStatus === "active" || props.row.effectiveStatus === "expiring-soon";
  const user = props.row.user;
  const portalLabel = user.role === "student" ? "Student Portal" : "Teacher Portal";
  const btn = "inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700";
  return <div className="flex flex-wrap items-center justify-start gap-2 lg:justify-end">
    {active
      ? <button type="button" onClick={props.onDeactivate} className={btn} aria-label={`Deactivate ${user.fullName}`} title="Deactivate account"><PowerOff className="size-4 text-rose-700 dark:text-rose-300" aria-hidden="true" />Disable</button>
      : <button type="button" onClick={props.onActivate} className={btn} aria-label={`Reactivate ${user.fullName}`} title="Reactivate account"><Power className="size-4 text-emerald-700 dark:text-emerald-300" aria-hidden="true" />Enable</button>}
    <button type="button" onClick={props.onEdit} className={btn} aria-label={`Edit ${user.fullName}`}><Edit3 className="size-4" aria-hidden="true" />Edit</button>
    <button type="button" onClick={props.onReset} className={btn} aria-label={`Reset password for ${user.fullName}`}>Reset Password</button>
    {user.role === "student" && <Link href={`/admin/users/${user.id}/specialty` as import("next").Route} className={btn} title="Assign student specialty">Specialty</Link>}
    {user.role === "student" && <Link href={`/admin/users/${user.id}/activity` as import("next").Route} className={btn} aria-label={`View activity for ${user.fullName}`}><Activity className="size-4" aria-hidden="true" />Activity</Link>}
    <button type="button" onClick={props.onDelete} className={`${btn} border-rose-200 text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300 dark:hover:bg-rose-950`} aria-label={`Delete ${user.fullName}`}><Trash2 className="size-4" aria-hidden="true" />Delete</button>
    <Link prefetch={false} href={`/admin/view-as/${user.role}/${user.id}` as import("next").Route} className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-teal-700 px-3 text-xs font-semibold text-white hover:bg-teal-800 dark:bg-teal-200 dark:text-slate-950" aria-label={`Open ${portalLabel} for ${user.fullName}`}>{portalLabel}</Link>
  </div>;
}

function Filter({ value, options, label, onChange }: { readonly value: string; readonly options: readonly (readonly [string, string])[]; readonly label: string; readonly onChange: (value: string) => void }) {
  return <AdminFilterSelect value={value} options={options} label={label} onChange={onChange} />;
}
function specialtyLabel(user: PlatformUser, names: ReadonlyMap<string, string>): string {
  if (user.role !== "student") return "—";
  return user.specialtyId ? names.get(user.specialtyId) ?? "Unrecognized" : "Unassigned";
}
function isEffectivelyActive(user: PlatformUser): boolean { return ["active", "expiring-soon"].includes(getEffectiveUserStatus(user)); }
function remainingLabel(user: PlatformUser, status: EffectiveUserStatus): string { if (status === "expired") return "Expired"; if (status === "inactive") return "Inactive"; if (user.role === "student") return "No account expiration"; if (!user.expirationDate) return "Not configured"; const days = getRemainingDays(user.expirationDate); return `${days} ${days === 1 ? "day" : "days"}`; }
function formatDate(value: string | null): string { if (!value) return "Not configured"; return new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(new Date(value.includes("T") ? value : `${value}T00:00:00`)); }
function unavailableResult(): ServerResult<never> { return { ok: false, error: { code: "NOT_FOUND", message: "The selected user is no longer available." } }; }
