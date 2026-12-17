import { addDays, addMonths, firstDayOfMonth, lastDayOfMonth, monthOf, type Day, type MonthKey } from "./dates";

/**
 * Harcama dönemi (hesap kesim dönemi). Kesim günü c (1–28) ise "M" dönemi
 * M-1 ayının c+1'inden M ayının c'sine kadardır; kredi kartı ekstresi gibi,
 * dönem bittiği ayın adını taşır. c = 0 takvim ayıdır (1'i – son gün).
 * Varlık ve getiri hesapları her zaman takvim ayıyla yapılır; bu yalnızca harcama içindir.
 */
export type Cutoff = number;
export const CALENDAR: Cutoff = 0;
export const MAX_CUTOFF = 28;

export function isValidCutoff(c: unknown): c is Cutoff {
  return typeof c === "number" && Number.isInteger(c) && c >= 0 && c <= MAX_CUTOFF;
}

const dayIn = (m: MonthKey, d: number): Day => `${m}-${String(d).padStart(2, "0")}`;

export type Range = { from: Day; to: Day };

export function periodRange(period: MonthKey, cutoff: Cutoff = CALENDAR): Range {
  if (!cutoff) return { from: firstDayOfMonth(period), to: lastDayOfMonth(period) };
  return { from: addDays(dayIn(addMonths(period, -1), cutoff), 1), to: dayIn(period, cutoff) };
}

/** Günün ait olduğu dönem. */
export function periodOf(day: Day, cutoff: Cutoff = CALENDAR): MonthKey {
  if (!cutoff) return monthOf(day);
  return Number(day.slice(8, 10)) <= cutoff ? monthOf(day) : addMonths(monthOf(day), 1);
}

export function inPeriod<T extends { date: Day }>(rows: readonly T[], period: MonthKey, cutoff: Cutoff = CALENDAR): T[] {
  const { from, to } = periodRange(period, cutoff);
  return rows.filter((r) => r.date >= from && r.date <= to);
}

/** Dönemin ilk günü ayın kaçı: takvim ayında 1, kesim 14'te 15. */
export function periodStartDay(cutoff: Cutoff = CALENDAR): number {
  return cutoff ? cutoff + 1 : 1;
}
