import { useSyncExternalStore } from "react";
import { feedback, type FeedbackKind } from "./feedback";

/** Bildirimdeki düğme (ör. "Geri al"). */
export type ToastAction = { label: string; run: () => void };

/**
 * Tek satırlık bildirim. Alt menünün hemen üstünde, ekran okuyucuya duyurulur.
 * Düğmeli bildirim daha uzun kalır; düğmeye basılınca kapanır.
 */
let current: { id: number; text: string; action?: ToastAction } | null = null;
const listeners = new Set<() => void>();
let timer: number | undefined;
let seq = 0;

const emit = () => listeners.forEach((l) => l());

export function dismissToast() {
  window.clearTimeout(timer);
  current = null;
  emit();
}

/** `sound` verilirse bildirimle birlikte o geri bildirim (ses/titreşim) çalınır. */
export function toast(text: string, sound?: FeedbackKind, action?: ToastAction) {
  if (sound) feedback(sound);
  current = { id: ++seq, text, action };
  emit();
  window.clearTimeout(timer);
  timer = window.setTimeout(dismissToast, action ? 6000 : 2600);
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
        <span
          key={msg.id}
          className="pointer-events-auto flex max-w-full items-center gap-1 rounded-full bg-ink py-0.5 pr-0.5 pl-4 text-[13px] font-semibold text-white shadow-nav"
        >
          <span className="min-w-0 py-1.5 pr-3">{msg.text}</span>
          {msg.action && (
            <button
              type="button"
              onClick={() => {
                const run = msg.action!.run;
                dismissToast();
                run();
              }}
              className="flex h-11 flex-none items-center rounded-full bg-white/12 px-4 font-bold text-[#C9BCFF]"
            >
              {msg.action.label}
            </button>
          )}
        </span>
      )}
    </div>
  );
}
