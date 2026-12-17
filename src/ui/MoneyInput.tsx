import { useLayoutEffect, useRef, type InputHTMLAttributes } from "react";
import { groupAmountInput } from "../domain/money";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "inputMode" | "type"> & {
  value: string;
  onChange: (v: string) => void;
};

/**
 * Yazarken binlik ayıran tutar kutusu: "200000" → "200.000", "1234,5" → "1.234,5".
 * Değer biçimli metindir; parseTL ile okunur. Biçimlemeden sonra imleç, solundaki
 * rakam ve virgül sayısı korunarak yerine konur; böylece ortadan düzeltme de çalışır.
 */
export function MoneyInput({ value, onChange, autoComplete = "off", ...rest }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const caret = useRef<number | null>(null);
  const shown = groupAmountInput(value);
  useLayoutEffect(() => {
    const el = input.current;
    const want = caret.current;
    caret.current = null;
    if (!el || want === null || document.activeElement !== el) return;
    let pos = 0;
    for (let seen = 0; pos < shown.length && seen < want; pos++) if (/[\d,]/.test(shown[pos]!)) seen++;
    el.setSelectionRange(pos, pos);
  }, [shown]);
  return (
    <input
      {...rest}
      ref={input}
      inputMode="decimal"
      autoComplete={autoComplete}
      value={shown}
      onChange={(e) => {
        const raw = e.target.value;
        const left = raw.slice(0, e.target.selectionStart ?? raw.length);
        // Sonda yazılan nokta virgüle döner: imleç hesabında onu da say.
        caret.current = (left.match(/[\d,]/g)?.length ?? 0) + (left.endsWith(".") && !raw.includes(",") && left === raw ? 1 : 0);
        onChange(groupAmountInput(raw, { deleting: raw.length < shown.length }));
      }}
    />
  );
}
