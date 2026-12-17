import { useEffect } from "react";
import { pressAmountKey, type AmountKey } from "./amountInput";
import { feedback } from "./feedback";
import { BackspaceIcon } from "./icons";

const KEYS: AmountKey[] = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ",", "0", "del"];

/** 3×4 tuş takımı. Açıkken fiziksel klavyeden rakam, virgül/nokta ve silme de kabul edilir. */
export function Keypad({ value, onChange, listen = true }: { value: string; onChange: (v: string) => void; listen?: boolean }) {
  useEffect(() => {
    if (!listen) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      let key: AmountKey | null = null;
      if (/^[0-9]$/.test(e.key)) key = e.key as AmountKey;
      else if (e.key === "," || e.key === ".") key = ",";
      else if (e.key === "Backspace") key = "del";
      if (key) {
        e.preventDefault();
        onChange(pressAmountKey(value, key));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [value, onChange, listen]);

  return (
    <div className="grid grid-cols-3 gap-2">
      {KEYS.map((k) => (
        <button
          key={k}
          type="button"
          aria-label={k === "del" ? "Sil" : k === "," ? "Virgül" : k}
          onClick={() => {
            feedback("tap"); // yalnızca hafif titreşim; tuşlarda ses yok
            onChange(pressAmountKey(value, k));
          }}
          className="flex h-[50px] items-center justify-center rounded-[16px] bg-bg text-[20px] font-bold text-ink active:bg-line"
        >
          {k === "del" ? <BackspaceIcon size={22} /> : k}
        </button>
      ))}
    </div>
  );
}
