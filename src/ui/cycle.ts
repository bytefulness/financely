import { useSyncExternalStore } from "react";
import { CALENDAR, isValidCutoff, periodRange, type Cutoff } from "../domain/cycle";
import type { MonthKey } from "../domain/dates";
import { shortDate } from "../domain/format";

/**
 * Kredi kartı tercihleri; cihazda saklanır. Kesim günü (0 = ay sonu) ekstre dönemini ve
 * taksit aylarını belirler; harcama ve bütçe takvim ayıyla sayılır. Son ödeme günü
 * (0 = belirtilmedi) yalnızca ekstrenin son ödeme tarihini göstermek için.
 */
function numberPref(key: string, valid: (n: number) => boolean, fallback: number) {
  const listeners = new Set<() => void>();
  const get = () => {
    try {
      const v = Number(localStorage.getItem(key) ?? String(fallback));
      return valid(v) ? v : fallback;
    } catch {
      return fallback;
    }
  };
  const set = (v: number) => {
    if (!valid(v)) return;
    try {
      localStorage.setItem(key, String(v));
    } catch {
      /* depolama kapalı olabilir */
    }
    listeners.forEach((l) => l());
  };
  const subscribe = (cb: () => void) => {
    listeners.add(cb);
    const onStorage = (e: StorageEvent) => e.key === key && cb();
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(cb);
      window.removeEventListener("storage", onStorage);
    };
  };
  const use = () => useSyncExternalStore(subscribe, get, () => fallback);
  return { get, set, use };
}

const cutoffPref = numberPref("finans:cutoff", isValidCutoff, CALENDAR);
export const setCutoff = (c: Cutoff) => cutoffPref.set(c);
export const useCutoff = (): Cutoff => cutoffPref.use();

export const MAX_DUE_DAY = 31;
const isValidDueDay = (d: number) => Number.isInteger(d) && d >= 0 && d <= MAX_DUE_DAY;
const dueDayPref = numberPref("finans:dueDay", isValidDueDay, 0);
export const setDueDay = (d: number) => dueDayPref.set(d);
export const useDueDay = (): number => dueDayPref.use();

/** Ekstre dönemi: "28 Ara – 27 Oca" (ay sonu kesimde "1 Ara – 31 Ara"). */
export function periodSpan(period: MonthKey, cutoff: Cutoff): string {
  const r = periodRange(period, cutoff);
  return `${shortDate(r.from)} – ${shortDate(r.to)}`;
}
