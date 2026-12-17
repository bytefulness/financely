import { useSyncExternalStore } from "react";

/** Selamlamada kullanılan isim; yalnızca bu cihazda tutulur, hiçbir yere gönderilmez. */
const KEY = "finans:name";
const listeners = new Set<() => void>();

function read(): string {
  try {
    return localStorage.getItem(KEY) ?? "";
  } catch {
    return "";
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

export function setProfileName(name: string) {
  try {
    const v = name.trim().slice(0, 24);
    if (v) localStorage.setItem(KEY, v);
    else localStorage.removeItem(KEY);
  } catch {
    /* depolama kapalı olabilir */
  }
  listeners.forEach((l) => l());
}

export function useProfileName(): string {
  return useSyncExternalStore(subscribe, read, () => "");
}
