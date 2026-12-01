import Link from "next/link";
import type { Route } from "next";
import { BookOpenCheck, Clock3, ClipboardList, Layers } from "lucide-react";
import { requireRole } from "@/lib/auth/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { readAllRows } from "@/lib/supabase/pagination";

type FixedExam = {
  readonly id: string;
  readonly bankId: string;
  readonly bankName: string;
  readonly title: string;
  readonly status: string;
  readonly minutes: number;
  readonly questions: number;
  readonly kind: "Past Exam" | "Shared Exam";
  readonly href: Route;
};

export default async function AdminMockExamsPage() {
  await requireRole("ADMIN");
  const db = createAdminClient();
  // Read-only catalog: existing published exams and drafts are left untouched.
  const [past, shared, banks, links] = await Promise.all([
    readAllRows((from, to) => db.from("past_exams")
      .select("id,question_bank_id,title,status,time_limit_minutes,exam_year,session")
      .order("id").range(from, to)),
    readAllRows((from, to) => db.from("shared_exams")
      .select("id,question_bank_id,title,status,time_limit_minutes,question_count")
      .order("id").range(from, to)),
    readAllRows((from, to) => db.from("question_banks")
      .select("id,name").order("id").range(from, to)),
    readAllRows((from, to) => db.from("past_exam_questions")
      .select("exam_id,question_id").order("exam_id").order("question_id").range(from, to)),
  ]);

  const bankName = new Map(banks.map(bank => [bank.id, bank.name]));
  const counts = new Map<string, number>();
  for (const link of links) counts.set(link.exam_id, (counts.get(link.exam_id) ?? 0) + 1);
  const items: FixedExam[] = [
    ...past.map(exam => ({
      id: exam.id,
      bankId: exam.question_bank_id,
      bankName: bankName.get(exam.question_bank_id) ?? "Course",
      title: exam.title,
      status: exam.status,
      minutes: exam.time_limit_minutes ?? 60,
      questions: counts.get(exam.id) ?? 0,
      kind: "Past Exam" as const,
      href: `/admin/question-banks/${encodeURIComponent(exam.question_bank_id)}/past-exams` as Route,
    })),
    ...shared.map(exam => ({
      id: exam.id,
      bankId: exam.question_bank_id,
      bankName: bankName.get(exam.question_bank_id) ?? "Course",
      title: exam.title,
      status: exam.status,
      minutes: exam.time_limit_minutes ?? 60,
      questions: exam.question_count ?? 0,
      kind: "Shared Exam" as const,
      href: `/admin/question-banks/${encodeURIComponent(exam.question_bank_id)}/shared-exams` as Route,
    })),
  ].sort((a, b) => a.bankName.localeCompare(b.bankName) || a.title.localeCompare(b.title));
  const publishedCount = items.filter(exam => exam.status === "PUBLISHED").length;

  return <main className="min-w-0 space-y-6 text-slate-900 dark:text-slate-100">
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-teal-700 dark:text-teal-300">Admin / Fixed exams</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950 dark:text-slate-50 sm:text-3xl">Mock Exams</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600 dark:text-slate-300">
          Every student taking a published Mock Exam receives the same fixed questions in the saved exam order.
          This is separate from randomized concept question banks. Student exams and active attempts are unchanged.
        </p>
      </div>
      <Link href="/admin/exam-tracks" className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-teal-700 px-5 py-3 text-sm font-semibold text-white hover:bg-teal-800 dark:bg-teal-200 dark:text-slate-950">
        Manage exam tracks
      </Link>
    </div>
    <div className="grid gap-3 sm:grid-cols-3">
      <Stat label="Fixed exam definitions" value={items.length} />
      <Stat label="Published exams" value={publishedCount} />
      <Stat label="Total published questions" value={items.filter(item => item.status === "PUBLISHED").reduce((total, item) => total + item.questions, 0)} />
    </div>
    {items.length === 0
      ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-700 dark:bg-slate-900">
          <ClipboardList className="mx-auto size-10 text-teal-700 dark:text-teal-300" aria-hidden="true" />
          <h2 className="mt-3 font-semibold">No fixed mock exams yet</h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">Create an exam inside an Exam Track to see it here.</p>
        </div>
      : <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {items.map(exam => <article key={`${exam.kind}-${exam.id}`} className="flex min-w-0 flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-800 dark:bg-teal-950 dark:text-teal-200"><BookOpenCheck className="size-5" aria-hidden="true" /></span>
            <span className={exam.status === "PUBLISHED" ? "rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" : "rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200"}>{exam.status === "PUBLISHED" ? "Published" : exam.status.toLowerCase()}</span>
          </div>
          <p className="mt-4 break-words text-xs font-semibold uppercase tracking-wide text-teal-700 dark:text-teal-300">{exam.bankName} · {exam.kind}</p>
          <h2 className="mt-2 break-words text-lg font-semibold text-slate-950 dark:text-slate-50">{exam.title}</h2>
          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-sm text-slate-600 dark:text-slate-300">
            <span className="inline-flex items-center gap-1.5"><Layers className="size-4" aria-hidden="true" />{exam.questions} fixed questions</span>
            <span className="inline-flex items-center gap-1.5"><Clock3 className="size-4" aria-hidden="true" />{exam.minutes} min</span>
          </div>
          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">All students share the same published question set; answers and source exam data are not modified here.</p>
          <Link href={exam.href} className="mt-5 inline-flex min-h-11 items-center justify-center rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 dark:bg-teal-200 dark:text-slate-950">
            Open exam management
          </Link>
        </article>)}
      </div>}
  </main>;
}

function Stat({label,value}:{readonly label:string;readonly value:number}) {
  return <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900">
    <p className="text-xs text-slate-500 dark:text-slate-300">{label}</p>
    <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-950 dark:text-slate-50">{value.toLocaleString()}</p>
  </div>;
}
