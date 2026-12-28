import { useLiveQuery } from "dexie-react-hooks";
import type { Day } from "../domain/dates";
import { newestFirst } from "../domain/expenses";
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

/** Bugüne kadarki son harcamalar; gelecek aylara yazılmış taksitler hariç. */
export function useRecentExpenses(limit: number, today: Day) {
  return useCachedLiveQuery(
    `recent:${limit}:${today}`,
    async () => {
      // Dizin yalnızca güne göre sıralar; aynı günün satırları kimlik sırasıyla gelir. Sınırdaki
      // günün hepsi alınıp kayıt anına göre sıralanır, yoksa son girilen harcama görünmeyebilir.
      const head = await db.expenses.where("date").belowOrEqual(today).reverse().limit(limit).toArray();
      const oldest = head.at(-1);
      if (!oldest) return [];
      const rows = await db.expenses.where("date").between(oldest.date, today, true, true).toArray();
      return rows.sort(newestFirst).slice(0, limit);
    },
    [limit, today],
  );
}

/** Düzenli ödemeler, ada göre. */
export function useRecurring() {
  return useCachedLiveQuery("recurring", async () => (await db.recurring.toArray()).sort((a, b) => a.name.localeCompare(b.name, "tr")), []);
}

/** Bir düzenli ödemeden eklenmiş harcamalar, yeniden eskiye (küçük veri, tarama yeter). */
export function useRecurringHistory(id: string | null) {
  return useCachedLiveQuery(
    `recurringHistory:${id}`,
    async () => (id ? (await db.expenses.filter((e) => e.recurringId === id).toArray()).sort((a, b) => (a.date < b.date ? 1 : -1)) : []),
    [id],
  );
}

/** Bugüne kadarki bütün harcamalar (arama için; tek kullanıcı, küçük veri). */
export function useExpensesUntil(today: Day) {
  return useCachedLiveQuery(`until:${today}`, () => db.expenses.where("date").belowOrEqual(today).toArray(), [today]);
}

export function useFirstExpenseDay() {
  return useCachedLiveQuery("firstExpenseDay", async () => (await db.expenses.orderBy("date").first())?.date ?? null, []);
}

/** Varlık hesapları için bütün olay kayıtları; tek kullanıcı, küçük veri. */
export function useLedger() {
  return useCachedLiveQuery("ledger", async () => {
    const [accounts, snapshots, movements, goldTrades, goldPrices, pots, potAllocations, cashExpenses] = await Promise.all([
      db.accounts.toArray(),
      db.snapshots.toArray(),
      db.movements.toArray(),
      db.goldTrades.toArray(),
      db.goldPrices.toArray(),
      db.pots.toArray(),
      db.potAllocations.toArray(),
      // Cüzdan bakiyesi için nakit harcamalar (tarama: tek kullanıcı, küçük veri).
      db.expenses.filter((e) => e.payment === "cash").toArray(),
    ]);
    return { accounts, snapshots, movements, goldTrades, goldPrices, pots, potAllocations, cashExpenses };
  }, []);
}

export type Ledger = NonNullable<ReturnType<typeof useLedger>>;
