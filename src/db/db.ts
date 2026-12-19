import Dexie, { type EntityTable } from "dexie";
import type {
  Account,
  BalanceSnapshot,
  Category,
  Expense,
  GoldPrice,
  GoldTrade,
  Movement,
  Pot,
  PotAllocation,
  Recurring,
} from "../domain/schemas";
import { withRecurringTitle } from "../domain/expenses";
import { cashAccount, seed } from "./seed";

export const DB_NAME = "finans";

export class FinansDB extends Dexie {
  categories!: EntityTable<Category, "id">;
  expenses!: EntityTable<Expense, "id">;
  accounts!: EntityTable<Account, "id">;
  snapshots!: EntityTable<BalanceSnapshot, "id">;
  movements!: EntityTable<Movement, "id">;
  goldTrades!: EntityTable<GoldTrade, "id">;
  goldPrices!: EntityTable<GoldPrice, "id">;
  pots!: EntityTable<Pot, "id">;
  potAllocations!: EntityTable<PotAllocation, "id">;
  recurring!: EntityTable<Recurring, "id">;

  constructor(name: string = DB_NAME) {
    super(name);

    // Sürüm migrasyonları buraya eklenir: yeni sürüm, eskisini silmeden altına yazılır.
    this.version(1).stores({
      categories: "id, order",
      expenses: "id, date, categoryId, [categoryId+date]",
      accounts: "id",
      snapshots: "id, [accountId+date]",
      movements: "id, date, type",
      goldTrades: "id, date, movementId",
      goldPrices: "id, date",
      pots: "id, accountId",
      potAllocations: "id, potId, date, movementId",
    });
    // 2: düzenli ödemeler.
    this.version(2).stores({ recurring: "id" });
    // 3: harcamaya başlık. Düzenli ödemeden gelenlerde notta duran ödeme adı başlığa taşınır.
    this.version(3)
      .stores({})
      .upgrade((tx) =>
        tx
          .table<Expense, string>("expenses")
          .toCollection()
          .modify((e, ref) => {
            const next = withRecurringTitle(e);
            if (next !== e) ref.value = next;
          }),
      );

    // 4: cüzdan (nakit) hesabı; harcamada isteğe bağlı `payment`. Eski harcamalar kart sayılır.
    this.version(4)
      .stores({})
      .upgrade(async (tx) => {
        const accounts = tx.table<Account, string>("accounts");
        const cash = cashAccount();
        if (!(await accounts.get(cash.id))) await accounts.add(cash);
      });

    // Yalnızca veritabanı ilk kez oluşturulduğunda çalışır.
    this.on("populate", (tx) => seed(tx));
  }
}

/** Uygulamanın tek veritabanı örneği. Testler kendi örneklerini oluşturur. */
export const db = new FinansDB();
