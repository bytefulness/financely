import { useLiveQuery } from "dexie-react-hooks";
import type { Day } from "../domain/dates";
import { db } from "./db";

/**
 * Okuma kancaları. useLiveQuery ilk çizimde undefined döner; veri değiştikçe
 * kendiliğinden yenilenir. Hesaplamalar domain/ fonksiyonlarıyla bileşende yapılır.
 *
 * Sayfalar arası geçişte tutarlar önce ₺0 görünüp sonra sıçramasın diye her
 * sorgunun son sonucu bellekte tutulur ve canlı sonuç gelene dek o gösterilir
 * (stale-while-revalidate). Yalnızca uygulamanın ilk açılışında undefined kalır.
 */
const lastResult = new Map<string, unknown>();

function useCachedLiveQuery<T>(key: string, query: () => Promise<T> | T, deps: unknown[]): T | undefined {
  const live = useLiveQuery(query, deps);
  if (live !== undefined) {
    lastResult.set(key, live);
    return live;
  }
  return lastResult.get(key) as T | undefined;
}

/** Bütün kategoriler (arşivliler dahil), sıraya göre. */
export function useCategories() {
  return useCachedLiveQuery("categories", () => db.categories.orderBy("order").toArray(), []);
}

export function useExpensesBetween(from: Day, to: Day) {
  return useCachedLiveQuery(`expenses:${from}:${to}`, () => db.expenses.where("date").between(from, to, true, true).toArray(), [from, to]);
}

export function useRecentExpenses(limit: number) {
  return useCachedLiveQuery(`recent:${limit}`, () => db.expenses.orderBy("date").reverse().limit(limit).toArray(), [limit]);
}

export function useFirstExpenseDay() {
  return useCachedLiveQuery("firstExpenseDay", async () => (await db.expenses.orderBy("date").first())?.date ?? null, []);
}

/** Varlık hesapları için bütün olay kayıtları; tek kullanıcı, küçük veri. */
export function useLedger() {
  return useCachedLiveQuery("ledger", async () => {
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
