import { CALENDAR, periodOf, periodRange, type Cutoff } from "./cycle";
import { addMonths, type Day, type MonthKey } from "./dates";
import type { Kurus } from "./money";
import { dueDate, nextMonth } from "./recurring";
import type { Expense, Recurring } from "./schemas";

/**
 * Önümüzdeki dönemlerde çıkacak paralar: düzenli ödemelerin henüz eklenmemiş ayları
 * ve ileri tarihe yazılmış harcamalar (taksitler). Düzenli ödemeler kayıt olarak
 * yazılmadığı için tahmindir; taksitler zaten kayıtlıdır, tarihi gelince sayılır.
 */

export type UpcomingItem =
  | {
      kind: "recurring";
      key: string;
      date: Day;
      amount: Kurus;
      categoryId: string;
      name: string;
      recurringId: string;
      auto: boolean;
      /** Vadesi geçmiş, onay bekliyor. */
      overdue: boolean;
    }
  | {
      kind: "installment";
      key: string;
      date: Day;
      amount: Kurus;
      categoryId: string;
      title: string | undefined;
      index: number;
      count: number;
    }
  | { kind: "planned"; key: string; date: Day; amount: Kurus; categoryId: string; title: string | undefined };

export type UpcomingPeriod = {
  period: MonthKey;
  from: Day;
  to: Day;
  items: UpcomingItem[];
  total: Kurus;
  recurringTotal: Kurus;
  installmentTotal: Kurus;
};

export const UPCOMING_PERIODS = 6;

/**
 * Dönem sonu tahmini: bugüne kadar harcanan + dönem bitmeden çıkacaklar (işlenmemiş ve
 * onay bekleyen düzenli ödemeler, ileri tarihli taksitler). Çıkacak bir şey yoksa null.
 */
export function periodForecast(spent: Kurus, current: UpcomingPeriod | undefined): { pending: Kurus; total: Kurus } | null {
  if (!current || current.total <= 0) return null;
  return { pending: current.total, total: spent + current.total };
}

/**
 * Bu dönemden başlayarak `count` dönem. Bu dönemde yalnızca bugünden sonra çıkacaklar
 * ve onay bekleyen düzenli ödemeler (vadesi geçmiş olsa da) yer alır. `expenses`
 * içinden yalnızca bugünden sonraki tarihliler alınır.
 */
export function upcomingPeriods(
  recurring: readonly Recurring[],
  expenses: readonly Expense[],
  today: Day,
  cutoff: Cutoff = CALENDAR,
  count: number = UPCOMING_PERIODS,
): UpcomingPeriod[] {
  const first = periodOf(today, cutoff);
  const periods = Array.from({ length: count }, (_, i) => {
    const period = addMonths(first, i);
    return { period, ...periodRange(period, cutoff), items: [] as UpcomingItem[] };
  });
  const last = periods.at(-1)!;
  const bucket = (date: Day) => (date < periods[0]!.from ? periods[0] : periods.find((p) => date >= p.from && date <= p.to));

  for (const r of recurring) {
    for (let month = nextMonth(r); ; month = addMonths(month, 1)) {
      const date = dueDate(month, r.day);
      if (date > last.to) break;
      bucket(date)?.items.push({
        kind: "recurring",
        key: `${r.id}:${month}`,
        date,
        amount: r.amount,
        categoryId: r.categoryId,
        name: r.name,
        recurringId: r.id,
        auto: r.auto,
        overdue: date <= today,
      });
    }
  }

  for (const e of expenses) {
    if (e.date <= today || e.date > last.to) continue;
    const base = { key: e.id, date: e.date, amount: e.amount, categoryId: e.categoryId, title: e.title };
    bucket(e.date)?.items.push(
      e.installment ? { kind: "installment", ...base, index: e.installment.index, count: e.installment.count } : { kind: "planned", ...base },
    );
  }

  return periods.map((p) => {
    const items = p.items.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : b.amount - a.amount));
    const sum = (pred: (i: UpcomingItem) => boolean) => items.filter(pred).reduce((s, i) => s + i.amount, 0);
    return {
      ...p,
      items,
      total: sum(() => true),
      recurringTotal: sum((i) => i.kind === "recurring"),
      installmentTotal: sum((i) => i.kind !== "recurring"),
    };
  });
}
