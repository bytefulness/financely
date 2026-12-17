import { useSyncExternalStore } from "react";
import { feedback, type FeedbackKind } from "./feedback";

/** Tek satırlık bildirim. Alt menünün hemen üstünde, ekran okuyucuya duyurulur. */
let current: { id: number; text: string } | null = null;
const listeners = new Set<() => void>();
let timer: number | undefined;
let seq = 0;

/** `sound` verilirse bildirimle birlikte o geri bildirim (ses/titreşim) çalınır. */
export function toast(text: string, sound?: FeedbackKind) {
  if (sound) feedback(sound);
  current = { id: ++seq, text };
  listeners.forEach((l) => l());
  window.clearTimeout(timer);
  timer = window.setTimeout(() => {
    current = null;
    listeners.forEach((l) => l());
  }, 2600);
}

export function Toaster() {
  const msg = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
    () => null,
  );
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(104px+env(safe-area-inset-bottom))] z-50 mx-auto flex w-full max-w-[430px] justify-center px-5"
    >
      {msg && (
        <span key={msg.id} className="rounded-full bg-ink px-4 py-2.5 text-[13px] font-semibold text-white shadow-nav">
          {msg.text}
        </span>
      )}
    </div>
  );
}
