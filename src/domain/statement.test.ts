import { describe, expect, it } from "vitest";
import type { Expense, Recurring } from "./schemas";
import { cardSummary, isCardCharge, statementDueDate, statementOf } from "./statement";

const exp = (id: string, date: string, amount: number, extra: Partial<Expense> = {}): Expense => ({
  id,
  date,
  amount,
  categoryId: "c",
  source: "manual",
  ...extra,
});

describe("kart ekstresi", () => {
  it("ekstreye yalnızca kart harcamaları ve kartla ödenen düzenli ödemeler girer", () => {
    expect(isCardCharge({})).toBe(true);
    expect(isCardCharge({ payment: "cash" })).toBe(false);
    expect(isCardCharge({ recurringId: "r" })).toBe(false);
    expect(isCardCharge({ recurringId: "r", payment: "card" })).toBe(true);
  });

  it("kesimden sonraki gün gelecek ayın ekstresine yazılır", () => {
    expect(statementOf("2026-12-27", 27)).toBe("2026-12");
    expect(statementOf("2026-12-28", 27)).toBe("2027-01");
    expect(statementOf("2026-12-31", 0)).toBe("2026-12");
  });

  it("son ödeme: kesimden sonraki ilk gün; kısa ayda ay sonu; belirtilmediyse yok", () => {
    expect(statementDueDate("2026-12-27", 6)).toBe("2027-01-06");
    expect(statementDueDate("2026-12-27", 30)).toBe("2026-12-30");
    expect(statementDueDate("2027-01-27", 30)).toBe("2027-01-30");
    expect(statementDueDate("2027-01-31", 31)).toBe("2027-02-28");
    expect(statementDueDate("2026-12-27", 0)).toBeNull();
  });

  it("süren ve kesilen ekstre: nakit ve hesaptan ödenen düzenli ödeme hariç, kesime kadar gelecekler ayrı", () => {
    const expenses = [
      exp("a", "2026-12-17", 1_000), // Aralık ekstresi
      exp("b", "2026-12-20", 500, { payment: "cash" }), // nakit: girmez
      exp("c", "2026-12-28", 300), // kesimden sonra: Ocak ekstresi
      exp("d", "2027-01-01", 2_000, { recurringId: "kredi" }), // hesaptan
      exp("e", "2027-01-17", 700, { installment: { planId: "p", index: 2, count: 3, total: 2_100 } }), // gelecek taksit
    ];
    const recurring: Recurring[] = [
      { id: "net", name: "Netflix", amount: 200, categoryId: "c", day: 10, startMonth: "2027-01", lastMonth: null, auto: true, card: true, createdAt: 1 },
      { id: "kira", name: "Kira", amount: 9_000, categoryId: "c", day: 5, startMonth: "2027-01", lastMonth: null, auto: true, createdAt: 2 },
    ];
    const s = cardSummary(expenses, recurring, "2026-12-29", 27, 6);
    expect(s.closed).toMatchObject({ period: "2026-12", total: 1_000, due: "2027-01-06" });
    expect(s.open).toMatchObject({ period: "2027-01", from: "2026-12-28", to: "2027-01-27", total: 300, pendingTotal: 900 });
    expect(s.open.pending.map((i) => i.key).sort()).toEqual(["e", "net:2027-01"]);
  });
});
