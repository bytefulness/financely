import { useId } from "react";
import { addMonths, type MonthKey } from "../domain/dates";
import { monthLabel, monthName } from "../domain/format";
import { ChevronDownIcon } from "./icons";

/** Ay hapı ("Aralık ⌄"); altında yerel <select> durur, böylece mobilde cihaz seçicisi açılır. */
export function MonthPicker({
  value,
  onChange,
  from,
  to,
}: {
  value: MonthKey;
  onChange: (m: MonthKey) => void;
  from: MonthKey;
  to: MonthKey;
}) {
  const id = useId();
  const months: MonthKey[] = [];
  for (let m = to; m >= from; m = addMonths(m, -1)) months.push(m);
  if (!months.includes(value)) months.push(value);

  return (
    <span className="relative inline-flex h-11 items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 text-[13px] font-bold text-accent-ink focus-within:outline-2 focus-within:outline-accent">
      <span aria-hidden="true">{monthName(value)}</span>
      <ChevronDownIcon size={14} />
      <label htmlFor={id} className="sr-only">
        Ay seç
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="absolute inset-0 cursor-pointer appearance-none opacity-0"
      >
        {months.map((m) => (
          <option key={m} value={m}>
            {monthLabel(m)}
          </option>
        ))}
      </select>
    </span>
  );
}
