import { describe, expect, it } from "vitest";
import type { Expense, Recurring } from "./schemas";
import { periodForecast, upcomingPeriods } from "./upcoming";

const T = "2026-12-17";
const rec = (over: Partial<Recurring>): Recurring => ({
  id: "10000000-0000-4000-8000-000000000001",
  name: "Kira",
  amount: 2_000_000,
  categoryId: "c1",
  day: 3,
  startMonth: "2026-11",
  lastMonth: null,
  auto: false,
  createdAt: 1,
  ...over,
});
const exp = (id: string, date: string, amount: number, installment?: { index: number; count: number }): Expense => ({
  id,
  date,
  amount,
  categoryId: "c2",
  source: "manual",
  ...(installment ? { installment: { planId: "p", total: amount * installment.count, ...installment } } : {}),
});

describe("dönem sonu tahmini", () => {
  it("harcanan + dönem bitmeden çıkacaklar; çıkacak yoksa null", () => {
    const p = { period: "2026-12", from: "2026-12-01", to: "2026-12-31", items: [], recurringTotal: 0, installmentTotal: 0 } as const;
    expect(periodForecast(10_000, { ...p, items: [], total: 4_000 })).toEqual({ pending: 4_000, total: 14_000 });
    expect(periodForecast(10_000, { ...p, items: [], total: 0 })).toBeNull();
    expect(periodForecast(10_000, undefined)).toBeNull();
  });
});

describe("gelecek ödemeler", () => {
  it("düzenli ödemeyi sıradaki aydan itibaren her döneme yazar; bekleyen ilk döneme düşer", () => {
    const out = upcomingPeriods([rec({ lastMonth: "2026-11" })], [], T, 0, 3);
    expect(out.map((p) => p.period)).toEqual(["2026-12", "2027-01", "2027-02"]);
    expect(out[0]!.items).toMatchObject([{ kind: "recurring", date: "2026-12-03", overdue: true }]);
    expect(out[1]!.items).toMatchObject([{ date: "2027-01-03", overdue: false }]);
    expect(out.map((p) => p.recurringTotal)).toEqual([2_000_000, 2_000_000, 2_000_000]);
  });

  it("işlenmiş ay tekrar gelmez", () => {
    const out = upcomingPeriods([rec({ lastMonth: "2026-12" })], [], T, 0, 2);
    expect(out[0]!.items).toEqual([]);
    expect(out[1]!.total).toBe(2_000_000);
  });

  it("taksitler bugünden sonraysa sayılır, geçmiş ya da pencere dışı olanlar alınmaz", () => {
    const out = upcomingPeriods(
      [],
      [
        exp("a", "2026-12-10", 100_000, { index: 1, count: 3 }),
        exp("b", "2027-01-01", 100_000, { index: 2, count: 3 }),
        exp("c", "2027-02-01", 100_000, { index: 3, count: 3 }),
        exp("d", "2026-12-28", 50_000),
        exp("e", "2027-09-01", 70_000, { index: 9, count: 9 }),
      ],
      T,
      0,
      3,
    );
    expect(out[0]!.items).toMatchObject([{ kind: "planned", key: "d" }]);
    expect(out[1]!.items).toMatchObject([{ kind: "installment", index: 2, count: 3 }]);
    expect(out.map((p) => p.installmentTotal)).toEqual([50_000, 100_000, 100_000]);
  });

  it("kesim gününe göre döneme düşer", () => {
    // Kesim 14: ayın 20'si bir sonraki döneme aittir.
    const out = upcomingPeriods([rec({ day: 20, lastMonth: "2026-11" })], [], T, 14, 2);
    expect(out[0]!.period).toBe("2027-01");
    expect(out[0]!.from).toBe("2026-12-15");
    expect(out[0]!.items).toMatchObject([{ date: "2026-12-20" }]);
    expect(out[1]!.items).toMatchObject([{ date: "2027-01-20" }]);
  });

  it("aynı gün büyük tutar önce; toplamlar türlere bölünür", () => {
    const out = upcomingPeriods([rec({ day: 1, lastMonth: "2026-12" })], [exp("x", "2027-01-01", 300_000, { index: 2, count: 4 })], T, 0, 2);
    expect(out[1]!.items.map((i) => i.kind)).toEqual(["recurring", "installment"]);
    expect(out[1]).toMatchObject({ total: 2_300_000, recurringTotal: 2_000_000, installmentTotal: 300_000 });
  });
});
