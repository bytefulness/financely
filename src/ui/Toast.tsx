import { useEffect, useId, useSyncExternalStore } from "react";
import { feedback, type FeedbackKind } from "./feedback";

/** Bildirimdeki düğme (ör. "Geri al"). */
export type ToastAction = { label: string; run: () => void };

/**
 * Tek satırlık bildirim, ekran okuyucuya duyurulur. Düğmeli bildirim daha uzun kalır;
 * düğmeye basılınca kapanır.
 *
 * Açık bir sheet (<dialog showModal>) sayfanın geri kalanını inert yapar; oradaki bildirimin
 * düğmesine basılamaz. Bu yüzden her sheet kendi Toaster'ını çizer ve bildirim yalnızca en
 * üstteki (en son açılan) Toaster'da görünür.
 */
type Msg = { id: number; text: string; action?: ToastAction };
let state: { msg: Msg | null; top: string | null } = { msg: null, top: null };
const hosts: string[] = [];
const listeners = new Set<() => void>();
let timer: number | undefined;
let seq = 0;

function set(patch: Partial<typeof state>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

export function dismissToast() {
  window.clearTimeout(timer);
  set({ msg: null });
}

/** `sound` verilirse bildirimle birlikte o geri bildirim (ses/titreşim) çalınır. */
export function toast(text: string, sound?: FeedbackKind, action?: ToastAction) {
  if (sound) feedback(sound);
  set({ msg: { id: ++seq, text, action } });
  window.clearTimeout(timer);
  timer = window.setTimeout(dismissToast, action ? 6000 : 2600);
}

export function Toaster({ placement = "nav" }: { placement?: "nav" | "sheet" }) {
  const id = useId();
  useEffect(() => {
    hosts.push(id);
    set({ top: hosts.at(-1) ?? null });
    return () => {
      hosts.splice(hosts.indexOf(id), 1);
      set({ top: hosts.at(-1) ?? null });
    };
  }, [id]);
  const { msg, top } = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => state,
    () => state,
  );
  const shown = top === id ? msg : null;
  return (
    <div
      aria-live="polite"
      className={`pointer-events-none fixed inset-x-0 z-50 mx-auto flex w-full max-w-[430px] justify-center px-5 ${
        placement === "nav" ? "bottom-[calc(104px+env(safe-area-inset-bottom))]" : "bottom-[calc(20px+env(safe-area-inset-bottom))]"
      }`}
    >
      {shown && (
        <span
          key={shown.id}
          className="pointer-events-auto flex max-w-full items-center gap-1 rounded-full bg-ink py-0.5 pr-0.5 pl-4 text-[13px] font-semibold text-white shadow-nav"
        >
          <span className="min-w-0 py-1.5 pr-3">{shown.text}</span>
          {shown.action && (
            <button
              type="button"
              onClick={() => {
                const run = shown.action!.run;
                dismissToast();
                run();
              }}
              className="flex h-11 flex-none items-center rounded-full bg-white/12 px-4 font-bold text-[#C9BCFF]"
            >
              {shown.action.label}
            </button>
          )}
        </span>
      )}
    </div>
  );
}
