"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, GripVertical, RotateCcw, X } from "lucide-react";

import {
  DEFAULT_USER_COLUMNS,
  USER_COLUMN_DEFINITIONS,
  moveUserColumn,
  normalizeUserColumns,
  type UserColumnId,
  type UserColumnSetting,
} from "@/features/users/user-column-settings";

/** Compact, native-dialog version of the provided Manage Columns reference. */
export function ManageUserColumnsDialog({ current, onSave, onCancel }: {
  readonly current: readonly UserColumnSetting[];
  readonly onSave: (columns: readonly UserColumnSetting[]) => void;
  readonly onCancel: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState(() => normalizeUserColumns(current));
  const [dragging, setDragging] = useState<UserColumnId | null>(null);
  const [announcement, setAnnouncement] = useState("");

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    if (!dialog.open) dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
      document.body.style.overflow = oldOverflow;
    };
  }, []);

  function toggle(id: UserColumnId) {
    const definition = USER_COLUMN_DEFINITIONS.find(column => column.id === id);
    if (definition?.required) return;
    setDraft(items => items.map(item => item.id === id ? { ...item, enabled: !item.enabled } : item));
  }

  function move(id: UserColumnId, direction: -1 | 1) {
    const position = draft.findIndex(item => item.id === id);
    const nextPosition = position + direction;
    if (position < 0 || nextPosition < 0 || nextPosition >= draft.length) return;
    const target = draft[nextPosition];
    if (!target) return;
    setDraft(items => moveUserColumn(items, id, target.id));
    const label = USER_COLUMN_DEFINITIONS.find(column => column.id === id)?.label ?? id;
    setAnnouncement(`${label} moved ${direction < 0 ? "left" : "right"}.`);
  }

  function drop(event: React.DragEvent<HTMLLIElement>, targetId: UserColumnId) {
    event.preventDefault();
    const raw = event.dataTransfer.getData("text/plain");
    const from = USER_COLUMN_DEFINITIONS.find(item => item.id === raw)?.id;
    if (from && from !== targetId) {
      setDraft(items => moveUserColumn(items, from, targetId));
      setAnnouncement("Column order updated.");
    }
    setDragging(null);
  }

  const enabled = draft.filter(item => item.enabled).length;

  return <dialog ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="manage-user-columns-heading"
    onCancel={event => { event.preventDefault(); onCancel(); }}
    className="m-auto max-h-[min(92dvh,820px)] w-[min(430px,calc(100vw-24px))] max-w-none flex-col overflow-hidden open:flex rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/55 dark:border-slate-600 dark:bg-[#172f3b] dark:text-slate-100">
    <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-600">
      <div className="min-w-0">
        <h2 id="manage-user-columns-heading" className="text-base font-semibold text-slate-950 dark:text-slate-50">Manage Columns</h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-300">{enabled} of {draft.length} columns visible</p>
      </div>
      <button type="button" aria-label="Close Manage Columns" onClick={onCancel}
        className="grid size-11 shrink-0 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-teal-700 dark:text-slate-200 dark:hover:bg-slate-700">
        <X className="size-4" aria-hidden="true" />
      </button>
    </div>
    <p id="manage-user-columns-hint" className="shrink-0 px-5 pt-3 text-xs leading-5 text-slate-600 dark:text-slate-300">
      Drag rows to move columns left or right. Use the arrow buttons on touch screens or with a keyboard.
      User and Actions always remain available.
    </p>
    <ul aria-describedby="manage-user-columns-hint" aria-label="Table columns, in display order"
      className="min-h-0 flex-1 space-y-0.5 overflow-y-auto overscroll-contain px-3 py-3">
      {draft.map((item, index) => {
        const definition = USER_COLUMN_DEFINITIONS.find(column => column.id === item.id);
        if (!definition) return null;
        return <li key={item.id} draggable onDragStart={event => {
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData("text/plain", item.id);
          setDragging(item.id);
        }} onDragOver={event => { event.preventDefault(); event.dataTransfer.dropEffect = "move"; }}
          onDrop={event => drop(event, item.id)} onDragEnd={() => setDragging(null)}
          className={`group flex min-h-12 items-center gap-2 rounded-lg border px-2 py-1.5 transition-colors ${dragging === item.id
            ? "border-teal-600 bg-teal-50 opacity-65 dark:bg-[#284856]"
            : "border-transparent hover:border-slate-200 hover:bg-slate-50 dark:hover:border-slate-600 dark:hover:bg-[#213e49]"}`}>
          <GripVertical className="size-[18px] shrink-0 cursor-grab text-slate-400 dark:text-slate-400" aria-hidden="true" />
          <button type="button" role="switch" aria-checked={item.enabled} disabled={definition.required}
            aria-label={`${definition.label} column`} title={definition.required ? "This column is always visible" : item.enabled ? "Hide column" : "Show column"}
            onClick={() => toggle(item.id)}
            className="grid h-11 w-12 shrink-0 place-items-center rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:cursor-not-allowed disabled:opacity-75">
            <span aria-hidden="true" className={`relative h-6 w-11 rounded-full transition-colors ${item.enabled
              ? "bg-blue-500 dark:bg-blue-400" : "bg-slate-300 dark:bg-slate-600"}`}>
              <span className={`pointer-events-none absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow transition-transform ${item.enabled ? "translate-x-5" : ""}`} />
            </span>
          </button>
          <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-800 dark:text-slate-100">
            {definition.label}
          </span>
          <div className="flex shrink-0 items-center gap-0.5">
            <button type="button" disabled={index === 0} onClick={() => move(item.id, -1)}
              aria-label={`Move ${definition.label} left`} title="Move left"
              className="grid size-9 place-items-center rounded-lg text-slate-600 hover:bg-slate-200 focus-visible:outline-2 focus-visible:outline-teal-700 disabled:opacity-25 dark:text-slate-200 dark:hover:bg-slate-600">
              <ArrowLeft className="size-4" aria-hidden="true" />
            </button>
            <button type="button" disabled={index === draft.length - 1} onClick={() => move(item.id, 1)}
              aria-label={`Move ${definition.label} right`} title="Move right"
              className="grid size-9 place-items-center rounded-lg text-slate-600 hover:bg-slate-200 focus-visible:outline-2 focus-visible:outline-teal-700 disabled:opacity-25 dark:text-slate-200 dark:hover:bg-slate-600">
              <ArrowRight className="size-4" aria-hidden="true" />
            </button>
          </div>
        </li>;
      })}
    </ul>
    <span role="status" aria-live="polite" className="sr-only">{announcement}</span>
    <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-slate-200 px-4 py-4 dark:border-slate-600">
      <button type="button" onClick={() => setDraft([...DEFAULT_USER_COLUMNS])}
        className="mr-auto inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-700">
        <RotateCcw className="size-4" aria-hidden="true" />Reset
      </button>
      <button type="button" onClick={onCancel}
        className="min-h-11 rounded-lg border border-slate-300 px-4 text-sm font-medium text-slate-800 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-700">
        Cancel
      </button>
      <button type="button" onClick={() => onSave(normalizeUserColumns(draft))}
        className="min-h-11 rounded-lg bg-blue-500 px-5 text-sm font-semibold text-white hover:bg-blue-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 dark:bg-blue-400 dark:text-slate-950 dark:hover:bg-blue-300">
        Save
      </button>
    </div>
  </dialog>;
}
