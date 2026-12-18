import { CALENDAR, periodOf, periodRange, type Cutoff } from "./cycle";
import { addMonths, daysBetween, type Day } from "./dates";
import type { Kurus } from "./money";
import type { Expense } from "./schemas";
import type { UpcomingPeriod } from "./upcoming";

/**
 * "Bugün ne kadar harcayabilirim?" Dönemin harcama payından, şimdiye kadar harcanan ve dönem bitmeden
 * çıkacağı bilinen ödemeler (onay bekleyen ya da sırası gelmemiş düzenli ödemeler, ileri tarihli
 * taksitler) düşülür; kalan, bugün dahil kalan günlere bölünür. Bugünün harcaması günlük paydan düşer;
 * böylece gün içinde harcadıkça pay azalır, ertesi gün yeniden hesaplanır.
 */

type ExpenseLike = Pick<Expense, "date" | "amount">;

export const AVERAGE_PERIODS = 3;

export type AllowanceBasis =
  | { kind: "budget"; amount: Kurus }
  /** Bütçe yoksa: harcama olan son (en fazla 3) kapanmış dönemin ortalaması. */
  | { kind: "average"; amount: Kurus; periods: number };

const floorLira = (k: number) => Math.floor(k / 100) * 100;

export function allowanceBasis(
  budget: Kurus | null,
  history: readonly ExpenseLike[],
  today: Day,
  cutoff: Cutoff = CALENDAR,
): AllowanceBasis | null {
  if (budget !== null && budget > 0) return { kind: "budget", amount: budget };
  const current = periodOf(today, cutoff);
  const totals: Kurus[] = [];
  for (let i = 1; i <= AVERAGE_PERIODS; i++) {
    const { from, to } = periodRange(addMonths(current, -i), cutoff);
    let t = 0;
    for (const e of history) if (e.date >= from && e.date <= to) t += e.amount;
    // Uygulamayı kullanmaya başlamadan önceki boş dönemler ortalamayı aşağı çekmesin.
    if (t > 0) totals.push(t);
  }
  if (totals.length === 0) return null;
  return { kind: "average", amount: floorLira(totals.reduce((s, t) => s + t, 0) / totals.length), periods: totals.length };
}

export type DailyAllowance = {
  basis: AllowanceBasis;
  /** Dönem başından dünün sonuna kadar harcanan. */
  spentBefore: Kurus;
  todaySpent: Kurus;
  /** Dönem bitmeden çıkacağı bilinen ödemeler. */
  committed: Kurus;
  /** Bugün dahil, dönemin kalan günleri. */
  daysLeft: number;
  /** Bugünün başında dönemde kalan pay (eksi olabilir). */
  remaining: Kurus;
  /** Günlük pay (tam liraya aşağı); kalan eksiyse 0. */
  perDay: Kurus;
  /** Bugün harcanabilecek kalan = günlük pay − bugünün harcaması (eksi olabilir). */
  leftToday: Kurus;
};

/** `expenses`: bu dönemin harcamaları (ileri tarihliler `upcoming` içinde sayıldığından atlanır). */
export function dailyAllowance(
  basis: AllowanceBasis,
  expenses: readonly ExpenseLike[],
  upcoming: Pick<UpcomingPeriod, "total"> | undefined,
  today: Day,
  cutoff: Cutoff = CALENDAR,
): DailyAllowance {
  const { from, to } = periodRange(periodOf(today, cutoff), cutoff);
  let spentBefore = 0;
  let todaySpent = 0;
  for (const e of expenses) {
    if (e.date < from || e.date > today) continue;
    if (e.date === today) todaySpent += e.amount;
    else spentBefore += e.amount;
  }
  const committed = upcoming?.total ?? 0;
  const daysLeft = daysBetween(today, to) + 1;
  const remaining = basis.amount - spentBefore - committed;
  const perDay = remaining > 0 ? floorLira(remaining / daysLeft) : 0;
  return { basis, spentBefore, todaySpent, committed, daysLeft, remaining, perDay, leftToday: perDay - todaySpent };
}
