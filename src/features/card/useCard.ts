import { useExpensesBetween, useRecurring } from "../../db/queries";
import { periodRange } from "../../domain/cycle";
import { addMonths, type Day } from "../../domain/dates";
import { cardSummary, statementOf, type CardSummary } from "../../domain/statement";
import { useCutoff, useDueDay } from "../../ui/cycle";

/** Süren ve son kesilen kart ekstresi (ana ekran kartı ve Harcamalar'daki satır için). */
export function useCardSummary(today: Day): CardSummary | undefined {
  const cutoff = useCutoff();
  const dueDay = useDueDay();
  const period = statementOf(today, cutoff);
  // Son kesilen ekstrenin başından süren ekstrenin sonuna; ileri tarihli taksitler dahil.
  const expenses = useExpensesBetween(periodRange(addMonths(period, -1), cutoff).from, periodRange(period, cutoff).to);
  const recurring = useRecurring();
  return expenses && recurring ? cardSummary(expenses, recurring, today, cutoff, dueDay) : undefined;
}
