import Link from "next/link";
import { BookOpen, ClipboardCheck } from "lucide-react";
import { notFound } from "next/navigation";

import { RoleScreen } from "@/features/dashboard/role-screen";

export default async function AdminPage({ params }: { params: Promise<{ section?: string[] }> }) {
  const { section } = await params;
  if (section?.[0] === "reports") notFound();
  if (section?.length) return <RoleScreen role="admin" section={section[0]} />;
  return <>
    <nav aria-label="Admin learning content shortcuts" className="mb-6 grid min-w-0 gap-3 sm:grid-cols-2">
      <Link href="/admin/question-banks" className="group flex min-w-0 items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-colors hover:border-teal-500 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-teal-600 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800">
        <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-800 dark:bg-teal-950 dark:text-teal-200"><BookOpen className="size-6" aria-hidden="true" /></span>
        <span className="min-w-0"><span className="block font-semibold text-slate-950 dark:text-slate-50">Question Banks</span><span className="mt-1 block text-sm leading-5 text-slate-600 dark:text-slate-300">Concepts · randomized questions for each attempt</span></span>
      </Link>
      <Link href="/admin/mock-exams" className="group flex min-w-0 items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-colors hover:border-teal-500 hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-teal-600 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800">
        <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-800 dark:bg-teal-950 dark:text-teal-200"><ClipboardCheck className="size-6" aria-hidden="true" /></span>
        <span className="min-w-0"><span className="block font-semibold text-slate-950 dark:text-slate-50">Mock Exams</span><span className="mt-1 block text-sm leading-5 text-slate-600 dark:text-slate-300">Fixed exam questions shared by all students</span></span>
      </Link>
    </nav>
    <RoleScreen role="admin" section={undefined} />
  </>;
}
