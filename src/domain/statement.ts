import { CALENDAR, periodOf, periodRange, type Cutoff } from "./cycle";
import { addMonths, daysInMonth, monthOf, type Day, type MonthKey } from "./dates";
import type { Kurus } from "./money";
import type { Expense, Recurring } from "./schemas";
import { upcomingPeriods, type UpcomingItem } from "./upcoming";

/**
 * Kredi kartı ekstresi. Harcama ve bütçe takvim ayıyla sayılır; kart borcu ise ekstre
 * dönemiyle: kesim günü c ise "Ocak ekstresi" (c Ara, c Oca] aralığındaki kart
 * harcamalarıdır (dönem `cycle.ts` ile aynı adlandırma). Nakit ve hesaptan ödenen
 * düzenli ödemeler ekstreye girmez.
 */

/** Ekstreye yazılan harcama: elle girilen kart harcaması ya da kartla ödenen düzenli ödeme. */
export function isCardCharge(e: Pick<Expense, "payment" | "recurringId">): boolean {
  // Düzenli ödemeden gelen eski kayıtlarda ödeme türü yok: hesaptan ödenmiş sayılır.
  return e.recurringId ? e.payment === "card" : e.payment !== "cash";
}

/** Günün yazıldığı ekstre; takvim ayından farklıysa etiket için ("28 Ara → Ocak ekstresi"). */
export function statementOf(day: Day, cutoff: Cutoff = CALENDAR): MonthKey {
  return periodOf(day, cutoff);
}

/** Kesimden sonraki ilk `dueDay`. günü (kısa ayda ayın son günü); 0 ise bilinmiyor. */
export function statementDueDate(closing: Day, dueDay: number): Day | null {
  if (!dueDay) return null;
  const at = (m: MonthKey) => `${m}-${String(Math.min(dueDay, daysInMonth(m))).padStart(2, "0")}`;
  const same = at(monthOf(closing));
  return same > closing ? same : at(addMonths(monthOf(closing), 1));
}

export type Statement = {
  period: MonthKey;
  from: Day;
  to: Day;
  /** Günü gelmiş kart harcamaları (yeniden eskiye sırası çağırana kalır). */
  items: Expense[];
  total: Kurus;
  due: Day | null;
};

/** Bir ekstrenin bugüne kadarki kart harcamaları. */
export function statement(expenses: readonly Expense[], period: MonthKey, today: Day, cutoff: Cutoff, dueDay: number): Statement {
  const { from, to } = periodRange(period, cutoff);
  const items = expenses.filter((e) => e.date >= from && e.date <= to && e.date <= today && isCardCharge(e));
  return { period, from, to, items, total: items.reduce((s, e) => s + e.amount, 0), due: statementDueDate(to, dueDay) };
}

export type CardSummary = {
  /** Süren ekstre: bugüne kadar yazılanlar ve kesime kadar gelecek taksit/kartlı düzenli ödemeler. */
  open: Statement & { pending: UpcomingItem[]; pendingTotal: Kurus };
  /** Son kesilen ekstre. */
  closed: Statement;
};

/**
 * Ana ekran ve ekstre ekranı için: süren ve son kesilen ekstre. `expenses` en az son
 * kesilen ekstrenin başından süren ekstrenin sonuna kadarki satırları (ileri tarihliler dahil) içermeli.
 */
export function cardSummary(
  expenses: readonly Expense[],
  recurring: readonly Recurring[],
  today: Day,
  cutoff: Cutoff,
  dueDay: number,
): CardSummary {
  const period = statementOf(today, cutoff);
  const open = statement(expenses, period, today, cutoff, dueDay);
  const future = expenses.filter((e) => e.date > today && isCardCharge(e));
  const next = upcomingPeriods(
    recurring.filter((r) => r.card),
    future,
    today,
    cutoff,
    1,
  )[0]!;
  return {
    open: { ...open, pending: next.items, pendingTotal: next.total },
    closed: statement(expenses, addMonths(period, -1), today, cutoff, dueDay),
  };
}
