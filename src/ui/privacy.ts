import { useCallback, useSyncExternalStore } from "react";
import { MASKED_AMOUNT, formatPercent, formatTL, type FormatTLOptions, type Kurus } from "../domain/money";

/** "Tutarları gizle" tercihi: cihazda hatırlanır, sekmeler arası eşitlenir. */
const KEY = "finans:hideAmounts";
const listeners = new Set<() => void>();

function read(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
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

export function setHidden(hidden: boolean) {
  try {
    localStorage.setItem(KEY, hidden ? "1" : "0");
  } catch {
    /* gizli sekmede depolama kapalı olabilir */
  }
  listeners.forEach((l) => l());
}

export function usePrivacy() {
  const hidden = useSyncExternalStore(subscribe, read, () => false);
  const toggle = useCallback(() => setHidden(!read()), []);
  return { hidden, toggle };
}

export const MASK_SHORT = "••••";

/** Gizlilik tercihine uyan biçimlendiriciler. */
export function useMoney() {
  const { hidden } = usePrivacy();
  return {
    hidden,
    tl: (k: Kurus, opts?: FormatTLOptions) => (hidden ? MASKED_AMOUNT : formatTL(k, opts)),
    /** İşaretli küçük farklar ("+₺6.120", "+%8,5") gizlide kısa maske. */
    delta: (k: Kurus, opts?: FormatTLOptions) => (hidden ? MASK_SHORT : formatTL(k, { ...opts, sign: "always" })),
    pct: (r: number, opts?: Parameters<typeof formatPercent>[1]) => (hidden ? MASK_SHORT : formatPercent(r, opts)),
    mask: (text: string) => (hidden ? MASK_SHORT : text),
  };
}
