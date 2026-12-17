import { useLiveQuery } from "dexie-react-hooks";
import type { Day } from "../domain/dates";
import { db } from "./db";

/**
 * Okuma kancaları. useLiveQuery ilk çizimde undefined döner; veri değiştikçe
 * kendiliğinden yenilenir. Hesaplamalar domain/ fonksiyonlarıyla bileşende yapılır.
 */

/** Bütün kategoriler (arşivliler dahil), sıraya göre. */
export function useCategories() {
  return useLiveQuery(() => db.categories.orderBy("order").toArray(), []);
}

export function useExpensesBetween(from: Day, to: Day) {
  return useLiveQuery(() => db.expenses.where("date").between(from, to, true, true).toArray(), [from, to]);
}

export function useRecentExpenses(limit: number) {
  return useLiveQuery(() => db.expenses.orderBy("date").reverse().limit(limit).toArray(), [limit]);
}

export function useFirstExpenseDay() {
  return useLiveQuery(async () => (await db.expenses.orderBy("date").first())?.date ?? null, []);
}

/** Varlık hesapları için bütün olay kayıtları; tek kullanıcı, küçük veri. */
export function useLedger() {
  return useLiveQuery(async () => {
    const [accounts, snapshots, movements, goldTrades, goldPrices, pots, potAllocations] = await Promise.all([
      db.accounts.toArray(),
      db.snapshots.toArray(),
      db.movements.toArray(),
      db.goldTrades.toArray(),
      db.goldPrices.toArray(),
      db.pots.toArray(),
      db.potAllocations.toArray(),
    ]);
    return { accounts, snapshots, movements, goldTrades, goldPrices, pots, potAllocations };
  }, []);
}

export type Ledger = NonNullable<ReturnType<typeof useLedger>>;
