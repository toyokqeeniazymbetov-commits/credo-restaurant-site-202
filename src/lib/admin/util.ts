export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID_RE.test(v);

export function reorderIds(ids: string[], id: string, dir: "up" | "down"): string[] {
  const i = ids.indexOf(id);
  const j = dir === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= ids.length) return ids;
  const out = [...ids];
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

export function diffFields<T extends Record<string, unknown>>(before: T, after: Partial<T>, keys: (keyof T)[]) {
  const changes: Record<string, { from: unknown; to: unknown }> = {};
  for (const k of keys) if (k in after && before[k] !== after[k]) changes[String(k)] = { from: before[k], to: after[k] };
  return changes;
}

export function formToRecord(fd: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of fd.entries()) if (typeof v === "string") out[k] = v;
  return out;
}

export interface FormState { error?: string; fields?: Record<string, string>; values?: Record<string, string> }
