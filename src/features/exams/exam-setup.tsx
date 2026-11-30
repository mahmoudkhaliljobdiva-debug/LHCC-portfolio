"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { Route } from "next";
import { startLearningExam, abandonLearningAttempt } from "@/actions/exams";
import { Select } from "@/components/ui/select";
import type { LearningSetup } from "@/types/past-exam";

export function ExamSetup({ initial, title, year, available, adminTimer, unfinishedAttemptId, unfinishedExpired = false }: { initial: LearningSetup; title: string; year?: number | null; available: number; adminTimer: boolean; unfinishedAttemptId?: string | undefined; unfinishedExpired?: boolean }) {
  const [setup,setSetup] = useState(initial); const [timed,setTimed] = useState(initial.timeLimitMinutes !== null);
  const [busy,setBusy] = useState(false); const [error,setError] = useState(""); const router = useRouter();
  const hasBlockingAttempt = Boolean(unfinishedAttemptId && !unfinishedExpired);
  const invalidSetup = !available || (!adminTimer && timed && !setup.timeLimitMinutes);

  async function start(endPrevious = false) {
    if (busy || invalidSetup || (hasBlockingAttempt && !endPrevious)) return;
    if (endPrevious && (!unfinishedAttemptId || !window.confirm(
      "End the previous unfinished attempt and start this exam? Your previous selections stay in history, but that unfinished attempt will not receive a score. This cannot be undone."
    ))) return;
    setBusy(true); setError("");
    try {
      if (endPrevious && unfinishedAttemptId) {
        const ended = await abandonLearningAttempt(unfinishedAttemptId);
        if (!ended.ok) { setError(ended.error.message); return; }
      }
      const result = await startLearningExam({
        ...setup, mode: adminTimer ? "EXAM" : setup.mode,
        timeLimitMinutes: adminTimer ? initial.timeLimitMinutes : timed ? setup.timeLimitMinutes : null,
      });
      if (result.ok) router.push(`/student/exams/${result.data}` as Route);
      else {
        setError(result.error.message);
        if (endPrevious) router.refresh();
      }
    } catch {
      setError("Unable to start. Please retry. Your saved answers have not been deleted.");
      if (endPrevious) router.refresh();
    } finally { setBusy(false); }
  }
  return <section className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 shadow-sm dark:border-slate-600 dark:bg-[#172f3b] dark:text-slate-100 sm:p-8"><p className="text-sm font-semibold text-teal-700 dark:text-teal-200">Prepare your session</p><h1 className="mt-2 break-words text-2xl font-semibold text-slate-950 dark:text-slate-50">{title}{year ? ` · ${year}` : ""}</h1><p className="mt-3 text-sm text-slate-600">{available} available questions · {(initial.source === "PAST" || initial.source === "SHARED") ? "Original questions in their original order" : initial.source === "RANDOM" ? "A securely selected random set, saved for this attempt" : "Complete collection in order"}</p>
    <div className="mt-7 grid gap-5 sm:grid-cols-2"><div className="min-w-0">{!adminTimer && <><label className="grid gap-2 text-sm font-medium text-slate-700">Learning mode<Select aria-describedby="learning-mode-help" value={setup.mode} onChange={e => setSetup({ ...setup,mode:e.target.value as LearningSetup["mode"] })} className="min-h-12 w-full rounded-xl border bg-slate-50 px-3"><option value="EXAM">Exam</option><option value="PRACTICE">Practice</option></Select></label><p id="learning-mode-help" className="mt-2 text-sm leading-6 text-slate-600">{setup.mode === "PRACTICE" ? "Practice: check each answer for feedback." : "Exam: feedback is available after submission."}</p></>}{adminTimer && <p className="rounded-xl border border-teal-200 bg-teal-50 p-4 text-sm font-semibold text-slate-950 dark:border-[#496b7a] dark:bg-[#213e49] dark:text-slate-50">Published exam mode · answers and score are shown after submission.</p>}</div>{initial.source === "RANDOM" && <label className="grid gap-2 text-sm font-medium text-slate-700">Question count<input type="number" min={1} max={Math.min(30,available)} value={setup.count} onChange={e => setSetup({ ...setup,count:Number(e.target.value) })} className="min-h-12 w-full rounded-xl border bg-slate-50 px-3" /></label>}</div>
    {initial.source === "RANDOM" && <div className="mt-5 space-y-3"><p className="text-sm leading-6 text-slate-600">Uses server-side question selection, not an external AI model. No questions or medical answers are invented. Metadata is used only where an administrator has supplied it.</p><label className="flex min-h-12 items-center gap-3 text-sm text-slate-700"><input type="checkbox" checked={setup.prioritizeIncorrect ?? false} onChange={e => setSetup({ ...setup, prioritizeIncorrect: e.target.checked })} className="size-4 shrink-0 accent-teal-700"/>Prioritize previously incorrect questions within each available group</label></div>}

    {adminTimer
      ? <section className="mt-7 rounded-2xl border border-teal-200 bg-teal-50 p-5 text-slate-950 dark:border-[#496b7a] dark:bg-[#213e49] dark:text-slate-50">
          <h2 className="font-semibold">Exam time set by LHCC administration</h2>
          <p className="mt-2 text-sm leading-6">{`${Math.floor((initial.timeLimitMinutes ?? 60)/60) ? `${Math.floor((initial.timeLimitMinutes ?? 60)/60)} ${Math.floor((initial.timeLimitMinutes ?? 60)/60) === 1 ? "hour" : "hours"}` : ""}${(initial.timeLimitMinutes ?? 60) % 60 ? ` ${(initial.timeLimitMinutes ?? 60) % 60} minutes` : ""} · Server-enforced countdown`}</p>
          <p className="mt-2 text-xs leading-5 text-teal-800 dark:text-slate-200">Students cannot change this exam timer. Only LHCC admins can configure its duration. Retakes are available after submission.</p>
        </section>
      : <>
        <fieldset className="mt-7"><legend className="font-semibold text-slate-950">Set your pace</legend><div className="mt-3 grid gap-3 sm:grid-cols-2">{[false,true].map(value => <label key={String(value)} className={`flex min-h-20 items-center gap-3 rounded-xl border p-4 text-sm ${timed===value ? "border-teal-600 bg-teal-50 dark:bg-slate-800" : ""}`}><input type="radio" name="timer" checked={timed===value} onChange={() => setTimed(value)} className="size-4 accent-teal-700" /><span><strong className="block text-slate-950">{value ? "Timed" : "Untimed"}</strong><span className="text-slate-600">{value ? "Server-enforced deadline" : "No countdown"}</span></span></label>)}</div></fieldset>
        {timed && <label className="mt-5 grid gap-2 text-sm font-medium text-slate-700">Time limit (minutes)<input type="number" min={1} max={1440} value={setup.timeLimitMinutes ?? ""} placeholder="Choose a time limit" onChange={e => setSetup({ ...setup,timeLimitMinutes:e.target.value ? Number(e.target.value) : null })} className="min-h-12 w-full rounded-xl border bg-slate-50 px-3" /><span className="font-normal text-slate-500">Set your own time for practice and random-question sessions.</span></label>}
      </>}
    {hasBlockingAttempt && <div role="status" className="mt-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-slate-900 dark:border-amber-700 dark:bg-[#49371e] dark:text-slate-100">
      <h2 className="text-base font-semibold">An unfinished exam is still open</h2>
      <p className="mt-2 text-sm leading-6">Choose to continue your saved exam or end it and start this session instead. Nothing will be discarded without your confirmation.</p>
      <div className="mt-4 flex flex-wrap gap-3">
        <Link href={`/student/exams/${unfinishedAttemptId}` as Route} className="inline-flex min-h-11 items-center rounded-lg border border-teal-700 px-4 py-2 text-sm font-semibold text-teal-800 dark:border-[#b7d9e2] dark:text-[#e6edf0]">Continue existing exam</Link>
        <button type="button" disabled={busy || invalidSetup} onClick={() => void start(true)}
          className="min-h-11 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 dark:bg-[#b7d9e2] dark:text-[#10232e]">
          {busy ? "Starting…" : "End previous attempt & start new"}
        </button>
      </div>
      <p className="mt-3 text-xs leading-5 text-amber-900 dark:text-amber-100">Ending an unfinished attempt stops it permanently. Saved selections remain in history, but it will not be graded.</p>
    </div>}
    {unfinishedAttemptId && unfinishedExpired && <p role="status" className="mt-6 rounded-xl border border-teal-200 bg-teal-50 p-4 text-sm leading-6 text-slate-900 dark:border-[#496b7a] dark:bg-[#213e49] dark:text-slate-100">
      Your previous exam timer has expired. Starting a new exam will automatically grade the expired attempt using its saved answers and keep the result in your history.
    </p>}
    {error && <p role="alert" className="mt-5 text-sm text-rose-700 dark:text-rose-300">{error}</p>}<button disabled={busy || invalidSetup || hasBlockingAttempt} onClick={() => void start()} className="mt-7 min-h-12 rounded-xl bg-teal-700 px-5 py-3 font-semibold text-white hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:opacity-50 dark:bg-[#b7d9e2] dark:text-[#10232e] dark:hover:bg-[#e6edf0]">{busy ? "Starting…" : "Start session"}</button><p className="mt-4 text-sm text-slate-500">Published exams use the administrator's fixed time limit. Only one exam can remain unfinished per course.</p>
  </section>;
}
