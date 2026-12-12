// PLACEHOLDER: Daily #1 date pending product sign-off.
export const DAILY_EPOCH_PLACEHOLDER = "2026-12-01";
export const DAILY_EPOCH_UTC = DAILY_EPOCH_PLACEHOLDER;
const UTC_DAY_MS = 86_400_000;

export function getUtcDateKey(nowMs: number): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

export function isUtcDateKey(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const midnightMs = Date.parse(`${value}T00:00:00.000Z`);
  return Number.isFinite(midnightMs) && getUtcDateKey(midnightMs) === value;
}

export function diffUtcDays(fromKey: string, toKey: string): number {
  return (
    Date.parse(`${toKey}T00:00:00.000Z`) -
    Date.parse(`${fromKey}T00:00:00.000Z`)
  ) / UTC_DAY_MS;
}

export function getDailyNumber(dateKey: string): number {
  return Math.max(1, diffUtcDays(DAILY_EPOCH_UTC, dateKey) + 1);
}

export function getNextUtcMidnightMs(nowMs: number): number {
  return (Math.floor(nowMs / UTC_DAY_MS) + 1) * UTC_DAY_MS;
}

export function formatCountdown(ms: number): string {
  const seconds = Math.ceil(Math.min(UTC_DAY_MS, Math.max(0, ms)) / 1000);
  return [
    Math.floor(seconds / 3600),
    Math.floor(seconds / 60) % 60,
    seconds % 60,
  ].map((part) => String(part).padStart(2, "0")).join(":");
}
