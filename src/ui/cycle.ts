import { useSyncExternalStore } from "react";
import { CALENDAR, isValidCutoff, periodRange, type Cutoff } from "../domain/cycle";
import type { MonthKey } from "../domain/dates";
import { shortDate } from "../domain/format";

/** Hesap kesim günü tercihi; cihazda saklanır (0 = ay sonu, takvim ayı). */
const KEY = "finans:cutoff";
const listeners = new Set<() => void>();

export function getCutoff(): Cutoff {
  try {
    const v = Number(localStorage.getItem(KEY) ?? "0");
    return isValidCutoff(v) ? v : CALENDAR;
  } catch {
    return CALENDAR;
  }
}

export function setCutoff(c: Cutoff) {
  if (!isValidCutoff(c)) return;
  try {
    localStorage.setItem(KEY, String(c));
  } catch {
    /* depolama kapalı olabilir */
  }
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => e.key === KEY && cb();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

export function useCutoff(): Cutoff {
  return useSyncExternalStore(subscribe, getCutoff, () => CALENDAR);
}

/** "15 Kas – 14 Ara"; takvim ayında null (ad yeterli). */
export function periodSpan(period: MonthKey, cutoff: Cutoff): string | null {
  if (!cutoff) return null;
  const r = periodRange(period, cutoff);
  return `${shortDate(r.from)} – ${shortDate(r.to)}`;
}
