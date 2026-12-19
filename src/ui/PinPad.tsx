import { useEffect, useRef, type ReactNode } from "react";
import { BackspaceIcon } from "./icons";
import { feedback } from "./feedback";
import { cx } from "./primitives";

/**
 * PIN noktaları ve büyük rakam tuşları. Kilit ekranında koyu (cam tuşlar), ayarlarda açık.
 * Telefonun klavyesi açılmaz; fiziksel klavyede rakamlar ve geri silme de çalışır.
 * `shake` her değiştiğinde noktalar sallanır (yanlış PIN).
 */
export function PinPad({
  length,
  value,
  onChange,
  onComplete,
  tone = "light",
  shake = 0,
  disabled = false,
  leftKey,
  label,
}: {
  length: number;
  value: string;
  onChange: (v: string) => void;
  onComplete: (pin: string) => void;
  tone?: "light" | "dark";
  shake?: number;
  disabled?: boolean;
  /** Sol alttaki boş tuş yerine (ör. Face ID düğmesi). */
  leftKey?: ReactNode;
  label: string;
}) {
  const dots = useRef<HTMLDivElement>(null);
  const dark = tone === "dark";

  // Son değeri ref'te tut: klavye dinleyicisi her tuşta yeniden kurulmasın.
  const state = useRef({ value, disabled, length, onChange, onComplete });
  state.current = { value, disabled, length, onChange, onComplete };

  function press(key: string) {
    const s = state.current;
    if (s.disabled) return;
    feedback("tap");
    if (key === "back") return s.onChange(s.value.slice(0, -1));
    if (s.value.length >= s.length) return;
    const next = s.value + key;
    s.onChange(next);
    if (next.length === s.length) s.onComplete(next);
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") press("back");
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!shake || !dots.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    dots.current.animate(
      [{ transform: "translateX(0)" }, { transform: "translateX(-10px)" }, { transform: "translateX(9px)" }, { transform: "translateX(-6px)" }, { transform: "translateX(3px)" }, { transform: "translateX(0)" }],
      { duration: 380, easing: "ease-out" },
    );
  }, [shake]);

  const keyClass = cx(
    "flex size-[74px] items-center justify-center rounded-full text-[28px] font-semibold transition-[transform,background-color] duration-100 select-none active:scale-95 disabled:opacity-40",
    dark ? "glass text-white active:bg-white/30" : "bg-bg text-ink active:bg-line",
  );

  return (
    <div className="flex flex-col items-center gap-10">
      <div ref={dots} role="img" aria-label={`${label}: ${value.length} / ${length} rakam girildi`} className="flex h-4 items-center gap-4">
        {Array.from({ length }, (_, i) => (
          <span
            key={i}
            className={cx(
              "size-3.5 rounded-full transition-[background-color,transform] duration-150",
              i < value.length ? (dark ? "scale-110 bg-white" : "scale-110 bg-accent") : dark ? "bg-white/25" : "bg-line",
            )}
          />
        ))}
      </div>
      <div className="grid grid-cols-3 gap-x-6 gap-y-4">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
          <button key={d} type="button" className={keyClass} disabled={disabled} onClick={() => press(d)}>
            {d}
          </button>
        ))}
        <span className="flex size-[74px] items-center justify-center">{leftKey}</span>
        <button type="button" className={keyClass} disabled={disabled} onClick={() => press("0")}>
          0
        </button>
        <button
          type="button"
          aria-label="Sil"
          disabled={disabled || value.length === 0}
          onClick={() => press("back")}
          className={cx("flex size-[74px] items-center justify-center rounded-full disabled:opacity-30", dark ? "text-white" : "text-ink")}
        >
          <BackspaceIcon size={26} />
        </button>
      </div>
    </div>
  );
}
