export const WINDOW_MINUTES = 15;
export const MAX_FAILURES_PER_EMAIL = 5;
export const MAX_FAILURES_PER_IP = 20;

interface Input {
  emailFailures: number; emailOldest: Date | null;
  ipFailures: number; ipOldest: Date | null;
  now: Date;
}

/** Блокировка входа после серии неудачных попыток за окно WINDOW_MINUTES. */
export function decideThrottle(i: Input): { blocked: boolean; retryAfterMinutes: number } {
  const wait = (oldest: Date | null) =>
    oldest ? Math.max(1, Math.ceil((oldest.getTime() + WINDOW_MINUTES * 60_000 - i.now.getTime()) / 60_000)) : WINDOW_MINUTES;
  const waits: number[] = [];
  if (i.emailFailures >= MAX_FAILURES_PER_EMAIL) waits.push(wait(i.emailOldest));
  if (i.ipFailures >= MAX_FAILURES_PER_IP) waits.push(wait(i.ipOldest));
  return waits.length ? { blocked: true, retryAfterMinutes: Math.max(...waits) } : { blocked: false, retryAfterMinutes: 0 };
}
