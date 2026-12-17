import { useId } from "react";
import type { Day } from "../domain/dates";
import { dateChipLabel } from "../domain/format";
import { CalendarIcon } from "./icons";
import { useToday } from "./useToday";

/** "Bugün, 17 Ara" hapı; dokununca cihazın tarih seçicisi açılır. Gelecek tarih seçilemez. */
export function DateChip({ value, onChange, label = "Tarih" }: { value: Day; onChange: (d: Day) => void; label?: string }) {
  const today = useToday();
  const id = useId();
  return (
    <span className="relative inline-flex h-11 items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 text-[13px] font-semibold text-ink focus-within:outline-2 focus-within:outline-accent">
      <CalendarIcon size={15} />
      <span aria-hidden="true">{dateChipLabel(value, today)}</span>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <input
        id={id}
        type="date"
        value={value}
        max={today}
        required
        onChange={(e) => e.target.value && onChange(e.target.value)}
        className="absolute inset-0 cursor-pointer opacity-0"
      />
    </span>
  );
}
