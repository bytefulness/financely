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

/** Cüzdanın kendi kayıtları (nakit harcamalar hariç): silinebilsin diye kimlikleriyle. */
export type CashEntry =
  | { kind: "add"; id: string; date: Day; amount: Kurus; note?: string }
  | { kind: "fromAccount"; id: string; date: Day; amount: Kurus }
  | { kind: "toAccount"; id: string; date: Day; amount: Kurus }
  | { kind: "count"; id: string; date: Day; amount: Kurus };

export function cashEntries(snapshots: readonly BalanceSnapshot[], movements: readonly Movement[], cashAccountId: string, today: Day): CashEntry[] {
  const out: CashEntry[] = [];
  for (const m of movements) {
    if (m.date > today) continue;
    if (m.type === "deposit" && m.accountId === cashAccountId) out.push({ kind: "add", id: m.id, date: m.date, amount: m.amount, note: m.note });
    else if (m.type === "transfer" && m.toAccountId === cashAccountId) out.push({ kind: "fromAccount", id: m.id, date: m.date, amount: m.amount });
    else if (m.type === "transfer" && m.fromAccountId === cashAccountId) out.push({ kind: "toAccount", id: m.id, date: m.date, amount: m.amount });
  }
  for (const s of snapshots) {
    if (s.accountId === cashAccountId && s.date <= today) out.push({ kind: "count", id: s.id, date: s.date, amount: s.balance });
  }
  // Yeniden eskiye; aynı gün sayım en üstte (gün sonu).
  return out.sort((a, b) => (a.date === b.date ? (a.kind === "count" ? -1 : b.kind === "count" ? 1 : 0) : a.date < b.date ? 1 : -1));
}

export type CashView = {
  /** Kayıtlara göre bugün cüzdanda olan; eksi olabilir. */
  balance: Kurus;
  /** Net varlıkta sayılan: eksi değil. */
  worth: Kurus;
  lastCount: Pick<BalanceSnapshot, "id" | "date" | "balance"> | null;
  /** Son kayıtlar (en çok 6), yeniden eskiye. */
  entries: CashEntry[];
  /** Bu ay cüzdana giren (hesaptan çekilen + elden eklenen) ve nakit harcanan. */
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
    entries: cashEntries(snapshots, movements, cashAccountId, today).slice(0, 6),
    monthIn: transfers.filter((f) => f.amount > 0 && inMonth(f.date)).reduce((s, f) => s + f.amount, 0),
    monthSpent: cashExpenses.filter((e) => inMonth(e.date)).reduce((s, e) => s + e.amount, 0),
    empty: snaps.length === 0 && transfers.length === 0 && cashExpenses.length === 0,
  };
}
