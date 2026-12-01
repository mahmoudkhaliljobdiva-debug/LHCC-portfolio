/** Browser-only preferences for the Admin Users table. No server-side schema or exam data changes. */
export const USER_COLUMN_SETTINGS_KEY = "lhcc:admin:users:columns:v1";

export const USER_COLUMN_DEFINITIONS = [
  { id: "user", label: "User", minWidth: 200, required: true },
  { id: "email", label: "Email", minWidth: 245, required: false },
  { id: "role", label: "Role", minWidth: 105, required: false },
  { id: "specialty", label: "Specialty", minWidth: 135, required: false },
  { id: "status", label: "Status", minWidth: 120, required: false },
  { id: "activation", label: "Activation", minWidth: 135, required: false },
  { id: "expiration", label: "Expiration", minWidth: 135, required: false },
  { id: "remaining", label: "Remaining", minWidth: 165, required: false },
  { id: "usage", label: "Usage", minWidth: 180, required: false },
  { id: "actions", label: "Actions", minWidth: 350, required: true },
] as const;

export type UserColumnId = (typeof USER_COLUMN_DEFINITIONS)[number]["id"];
export type UserColumnSetting = { readonly id: UserColumnId; readonly enabled: boolean };

export const DEFAULT_USER_COLUMNS: readonly UserColumnSetting[] =
  USER_COLUMN_DEFINITIONS.map(column => ({ id: column.id, enabled: true }));

const validIds = new Set<string>(USER_COLUMN_DEFINITIONS.map(column => column.id));
const mandatoryIds = new Set<string>(USER_COLUMN_DEFINITIONS.filter(column => column.required).map(column => column.id));

/** Validate localStorage payloads and preserve all new columns on future releases. */
export function normalizeUserColumns(value: unknown): UserColumnSetting[] {
  if (!Array.isArray(value)) return [...DEFAULT_USER_COLUMNS];
  const seen = new Set<string>();
  const ordered: UserColumnSetting[] = [];

  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const candidate = item as { id?: unknown; enabled?: unknown };
    if (typeof candidate.id !== "string" || !validIds.has(candidate.id)
      || typeof candidate.enabled !== "boolean" || seen.has(candidate.id)) continue;
    const id = candidate.id as UserColumnId;
    ordered.push({ id, enabled: mandatoryIds.has(id) || candidate.enabled });
    seen.add(id);
  }

  for (const column of DEFAULT_USER_COLUMNS) {
    if (!seen.has(column.id)) ordered.push(column);
  }

  return ordered;
}

export function visibleUserColumns(settings: readonly UserColumnSetting[]): UserColumnId[] {
  return normalizeUserColumns(settings).filter(column => column.enabled).map(column => column.id);
}

export function moveUserColumn(settings: readonly UserColumnSetting[], source: UserColumnId, target: UserColumnId): UserColumnSetting[] {
  const list = normalizeUserColumns(settings);
  const from = list.findIndex(column => column.id === source);
  const to = list.findIndex(column => column.id === target);
  if (from < 0 || to < 0 || from === to) return list;
  const [entry] = list.splice(from, 1);
  if (!entry) return list;
  list.splice(to, 0, entry);
  return list;
}
