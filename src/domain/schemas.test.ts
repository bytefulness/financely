import { describe, expect, it } from "vitest";
import { Category, Expense, GoldTrade, Movement, PotAllocation } from "./schemas";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

describe("Expense", () => {
  it("kaynak varsayılan olarak manual", () => {
    const e = Expense.parse({ id: id(1), date: "2026-12-17", amount: 84_200, categoryId: id(2) });
    expect(e.source).toBe("manual");
  });

  it("geçersiz takvim günü, ondalıklı ya da sıfır tutarı reddeder", () => {
    const base = { id: id(1), date: "2026-12-17", amount: 100, categoryId: id(2) };
    expect(Expense.safeParse({ ...base, date: "2026-02-30" }).success).toBe(false);
    expect(Expense.safeParse({ ...base, date: "17.12.2026" }).success).toBe(false);
    expect(Expense.safeParse({ ...base, amount: 10.5 }).success).toBe(false);
    expect(Expense.safeParse({ ...base, amount: 0 }).success).toBe(false);
  });

  it("başlık 60, not 500 karakteri geçemez; not çok satırlı olabilir", () => {
    const base = { id: id(1), date: "2026-12-17", amount: 100, categoryId: id(2) };
    expect(Expense.safeParse({ ...base, title: "x".repeat(60), note: "a\nb".padEnd(500, "c") }).success).toBe(true);
    expect(Expense.safeParse({ ...base, title: "x".repeat(61) }).success).toBe(false);
    expect(Expense.safeParse({ ...base, note: "x".repeat(501) }).success).toBe(false);
  });
});

describe("Category", () => {
  it("isim boş olamaz, 32 karakteri geçemez", () => {
    const base = { id: id(1), icon: "cart", order: 0, monthlyBudget: null, archived: false };
    expect(Category.safeParse({ ...base, name: "Market" }).success).toBe(true);
    expect(Category.safeParse({ ...base, name: "   " }).success).toBe(false);
    expect(Category.safeParse({ ...base, name: "x".repeat(33) }).success).toBe(false);
  });
});

describe("Movement", () => {
  const transfer = { type: "transfer", id: id(1), date: "2026-12-01", fromAccountId: id(2), toAccountId: id(3), amount: 850_000 };

  it("türüne göre ayrışır", () => {
    expect(Movement.parse(transfer).type).toBe("transfer");
    expect(
      Movement.safeParse({ type: "deposit", id: id(1), date: "2026-12-01", accountId: id(2), amount: 100, potId: null }).success,
    ).toBe(true);
  });

  it("aynı hesaba aktarım reddedilir", () => {
    expect(Movement.safeParse({ ...transfer, toAccountId: id(2) }).success).toBe(false);
  });

  it("gram ve gram fiyatı birlikte girilmeli", () => {
    expect(Movement.safeParse({ ...transfer, goldGrams: 2.5 }).success).toBe(false);
    expect(Movement.safeParse({ ...transfer, goldGrams: 2.5, pricePerGram: 340_000 }).success).toBe(true);
  });
});

describe("GoldTrade ve PotAllocation", () => {
  it("sıfır gram ya da sıfır tutar reddedilir; satışta eksi gram geçerli", () => {
    const g = { id: id(1), date: "2026-12-01", grams: -2, pricePerGram: 350_000, movementId: null };
    expect(GoldTrade.safeParse(g).success).toBe(true);
    expect(GoldTrade.safeParse({ ...g, grams: 0 }).success).toBe(false);

    const a = { id: id(1), date: "2026-12-01", potId: id(2), amount: -500, movementId: null };
    expect(PotAllocation.safeParse(a).success).toBe(true);
    expect(PotAllocation.safeParse({ ...a, amount: 0 }).success).toBe(false);
  });
});
