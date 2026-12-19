import { monthOf, type Day } from "./dates";
import type { Kurus } from "./money";
import { accountFlows, type Flow } from "./returns";
import type { BalanceSnapshot, Expense, Movement } from "./schemas";

/**
 * Cüzdan (nakit). Faiz ya da getiri yok: bakiye, son sayımın üstüne sonraki akışların
 * toplamıdır. Akışlar: hesaptan cüzdana aktarım (+), cüzdandan hesaba aktarım (−) ve
 * nakit harcamalar (−). Sayım o günün SONUNDAKİ tutardır; o günün akışlarını içerir
 * (bakiye girişiyle aynı kural).
 */

/** Cüzdan hesabının sabit kimliği (db/seed.ts buradan alır). */
export const CASH_ACCOUNT_ID = "00000000-0000-4000-8000-0000000000a3";

export type CashExpense = Pick<Expense, "date" | "amount">;

/** Ödeme türü; eski kayıtlarda alan yok, kart sayılır. */
export type Payment = "card" | "cash";
export const paymentOf = (e: Pick<Expense, "payment">): Payment => (e.payment === "cash" ? "cash" : "card");
export const isCash = (e: Pick<Expense, "payment">): boolean => e.payment === "cash";

export function cashFlows(movements: readonly Movement[], cashExpenses: readonly CashExpense[], cashAccountId: string): Flow[] {
  return [...accountFlows(movements, cashAccountId), ...cashExpenses.map((e) => ({ date: e.date, amount: -e.amount }))];
}

/** Bir günün sonunda cüzdandaki nakit. Eksiye düşebilir (kayıtsız para harcanmış): arayüz sayım ister. */
export function cashBalanceOn(snapshots: readonly Pick<BalanceSnapshot, "date" | "balance">[], flows: readonly Flow[], day: Day): Kurus {
  let last: { date: Day; balance: Kurus } | null = null;
  for (const s of snapshots) {
    if (s.date > day) continue;
    if (!last || s.date >= last.date) last = s;
  }
  let total = last?.balance ?? 0;
  for (const f of flows) {
    if (f.date > day) continue;
    if (last && f.date <= last.date) continue;
    total += f.amount;
  }
  return total;
}

export type CashView = {
  /** Kayıtlara göre bugün cüzdanda olan; eksi olabilir. */
  balance: Kurus;
  /** Net varlıkta sayılan: eksi değil. */
  worth: Kurus;
  lastCount: Pick<BalanceSnapshot, "id" | "date" | "balance"> | null;
  /** Bu ay cüzdana giren ve nakit harcanan. */
  monthIn: Kurus;
  monthSpent: Kurus;
  /** Hiç kaydı yoksa (sayım, aktarım, nakit harcama) cüzdan gösterilmeyebilir. */
  empty: boolean;
};

export function cashView(
  snapshots: readonly BalanceSnapshot[],
  movements: readonly Movement[],
  cashExpenses: readonly CashExpense[],
  cashAccountId: string,
  today: Day,
): CashView {
  const snaps = snapshots.filter((s) => s.accountId === cashAccountId);
  const transfers = accountFlows(movements, cashAccountId);
  const balance = cashBalanceOn(snaps, cashFlows(movements, cashExpenses, cashAccountId), today);
  const month = monthOf(today);
  const inMonth = (d: Day) => d <= today && monthOf(d) === month;
  const lastCount = snaps.filter((s) => s.date <= today).sort((a, b) => (a.date < b.date ? -1 : 1)).at(-1) ?? null;
  return {
    balance,
    worth: Math.max(0, balance),
    lastCount,
    monthIn: transfers.filter((f) => f.amount > 0 && inMonth(f.date)).reduce((s, f) => s + f.amount, 0),
    monthSpent: cashExpenses.filter((e) => inMonth(e.date)).reduce((s, e) => s + e.amount, 0),
    empty: snaps.length === 0 && transfers.length === 0 && cashExpenses.length === 0,
  };
}
