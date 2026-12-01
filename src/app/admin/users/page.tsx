import { listUsers } from "@/actions/admin-users";
import { AdminUsersPage } from "@/features/users/admin-users-page";
import { getAdminUserUsageSummaries } from "@/lib/data/server";
import { getAdminBankOptions } from "@/lib/bank-access/server";
import { createAdminClient } from "@/lib/supabase/admin";

export default async function UsersPage({ searchParams }: { readonly searchParams: Promise<{ role?: string }> }) {
  const { role } = await searchParams;
  const initialRole = role === "STUDENT" ? "student" : role === "TEACHER" ? "teacher" : "all";
  const [result, usage, banks, specialties] = await Promise.all([
    listUsers(), getAdminUserUsageSummaries(), getAdminBankOptions(),
    createAdminClient().from("specialties").select("id,name,slug").eq("published", true).order("display_order"),
  ]);
  return <AdminUsersPage banks={banks} specialties={specialties.data ?? []}
    initialRole={initialRole} initialUsers={result.ok ? result.data : []} usage={usage}
    initialError={!result.ok ? result.error.message : specialties.error ? "Specialty filter could not be loaded." : undefined} />;
}
