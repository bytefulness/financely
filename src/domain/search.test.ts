import { describe, expect, it } from "vitest";
import type { Expense } from "./schemas";
import { EMPTY_FILTER, filterExpenses, fold, groupByMonth, isFilterActive, presetRange } from "./search";

const TODAY = "2026-12-17";
const MARKET = "00000000-0000-4000-8000-000000000001";
const CAFE = "00000000-0000-4000-8000-000000000002";
const names: Record<string, string> = { [MARKET]: "Market", [CAFE]: "Yeme-içme" };
let n = 0;
const e = (date: string, amount: number, categoryId: string, note?: string): Expense => ({
  id: `10000000-0000-4000-8000-${String(++n).padStart(12, "0")}`,
  date,
  amount,
  categoryId,
  source: "manual",
  ...(note ? { note } : {}),
});

const list = [
  e("2026-12-16", 8_500, CAFE, "Çay ve simit"),
  e("2026-12-10", 120_000, MARKET, "Haftalık alışveriş"),
  e("2026-11-02", 45_000, CAFE, "IŞIK Kafe"),
  e("2026-01-15", 3_000, MARKET),
  e("2027-01-15", 50_000, MARKET, "Gelecek taksit"),
];
const run = (f: Partial<typeof EMPTY_FILTER>) => filterExpenses(list, { ...EMPTY_FILTER, ...f }, (id) => names[id] ?? "", TODAY).map((x) => x.note ?? x.date);

describe("harcama arama", () => {
  it("ödeme türü: nakit yalnızca nakitleri, kart alanı olmayan eski kayıtları da getirir", () => {
    const cash = { ...e("2026-12-12", 2_000, CAFE, "Simitçi"), payment: "cash" as const };
    const all = [...list, cash];
    const notes = (payment: "cash" | "card") =>
      filterExpenses(all, { ...EMPTY_FILTER, payment }, (id) => names[id] ?? "", TODAY).map((x) => x.note ?? x.date);
    expect(notes("cash")).toEqual(["Simitçi"]);
    expect(notes("card")).not.toContain("Simitçi");
    expect(notes("card")).toContain("Çay ve simit");
    expect(isFilterActive({ ...EMPTY_FILTER, payment: "cash" })).toBe(true);
  });

  it("Türkçe harf ve büyük/küçük harf fark etmez", () => {
    expect(fold("  Çay IŞIK İzmir ğüöş ")).toBe("cay isik izmir guos");
    expect(run({ text: "cay" })).toEqual(["Çay ve simit"]);
    expect(run({ text: "işık" })).toEqual(["IŞIK Kafe"]);
  });

  it("başlıkta da arar", () => {
    const titled = { ...e("2026-12-12", 2_000, MARKET), title: "Migros", note: "süt" };
    const found = filterExpenses([...list, titled], { ...EMPTY_FILTER, text: "migros süt" }, (id) => names[id] ?? "", TODAY);
    expect(found.map((x) => x.title)).toEqual(["Migros"]);
  });

  it("kategori adında da arar; kelimelerin hepsi geçmeli", () => {
    expect(run({ text: "yeme" })).toEqual(["Çay ve simit", "IŞIK Kafe"]);
    expect(run({ text: "yeme kafe" })).toEqual(["IŞIK Kafe"]);
    expect(run({ text: "market haftalık" })).toEqual(["Haftalık alışveriş"]);
  });

  it("kategori, tutar aralığı ve tarih; gelecek satırlar dışarıda", () => {
    expect(run({})).toEqual(["Çay ve simit", "Haftalık alışveriş", "IŞIK Kafe", "2026-01-15"]);
    expect(run({ categoryIds: [MARKET] })).toEqual(["Haftalık alışveriş", "2026-01-15"]);
    expect(run({ min: 10_000, max: 100_000 })).toEqual(["IŞIK Kafe"]);
    expect(run({ min: 100_000, max: 10_000 })).toEqual(["IŞIK Kafe"]);
    expect(run({ min: 50_000 })).toEqual(["Haftalık alışveriş"]);
    expect(run({ date: "30d" })).toEqual(["Çay ve simit", "Haftalık alışveriş"]);
    expect(run({ date: "year" })).toHaveLength(4);
  });

  it("tarih ön ayarları ve etkin filtre", () => {
    expect(presetRange("30d", TODAY)).toEqual({ from: "2026-11-18", to: TODAY });
    expect(presetRange("3m", TODAY).from).toBe("2026-09-19");
    expect(presetRange("all", TODAY).from).toBeNull();
    expect(isFilterActive(EMPTY_FILTER)).toBe(false);
    expect(isFilterActive({ ...EMPTY_FILTER, text: "  " })).toBe(false);
    expect(isFilterActive({ ...EMPTY_FILTER, max: 1 })).toBe(true);
  });

  it("aylara böler ve toplar", () => {
    const res = filterExpenses(list, EMPTY_FILTER, (id) => names[id]!, TODAY);
    expect(groupByMonth(res).map((g) => [g.month, g.total, g.items.length])).toEqual([
      ["2026-12", 128_500, 2],
      ["2026-11", 45_000, 1],
      ["2026-01", 3_000, 1],
    ]);
  });
});
