import { describe, expect, it } from "vitest";
import type { LedgerData } from "./assets";
import { claudeSummary, diffSentence, monthReport, netWorthAt } from "./summary";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const A = id(100);
const TL = (n: number) => Math.round(n * 100);
const cat = (n: number, name: string, budget: number | null = null) => ({ id: id(n), name, monthlyBudget: budget === null ? null : TL(budget), archived: false });
const exp = (date: string, c: number, amount: number) => ({ date, categoryId: id(c), amount: TL(amount) });

const categories = [cat(1, "Market", 10_000), cat(2, "Yeme-içme", 4_000), cat(3, "Faturalar"), cat(4, "Eğlence")];

const expenses = [
  // Ekim
  exp("2026-10-05", 1, 6_000),
  // Kasım
  exp("2026-11-03", 1, 7_000),
  exp("2026-11-10", 2, 3_000),
  exp("2026-11-20", 3, 2_000),
  // Aralık
  exp("2026-12-02", 1, 9_000),
  exp("2026-12-05", 2, 1_000),
  exp("2026-12-09", 4, 1_500),
  exp("2026-12-30", 1, 99_999), // gelecekte: sayılmaz
];

const empty: LedgerData = { snapshots: [], movements: [], goldTrades: [], goldPrices: [], pots: [], potAllocations: [] };

const ledger: LedgerData = {
  snapshots: [
    { id: id(10), accountId: A, date: "2026-10-31", balance: TL(100_000) },
    { id: id(11), accountId: A, date: "2026-11-30", balance: TL(103_000) },
    { id: id(12), accountId: A, date: "2026-12-15", balance: TL(110_000) },
  ],
  movements: [
    { type: "deposit", id: id(20), date: "2026-12-05", accountId: A, amount: TL(8_000), potId: null },
    { type: "withdraw", id: id(21), date: "2026-12-10", accountId: A, amount: TL(2_000), potId: null },
  ],
  goldTrades: [{ id: id(30), date: "2026-10-01", grams: 10, pricePerGram: TL(3_000), movementId: null }],
  goldPrices: [
    { id: id(31), date: "2026-11-30", pricePerGram: TL(3_100) },
    { id: id(32), date: "2026-12-15", pricePerGram: TL(3_200) },
  ],
  pots: [{ id: id(40), name: "Ayşe'nin düğünü", kind: "saving", target: TL(50_000), style: "dark", accountId: A, archived: false }],
  potAllocations: [{ id: id(41), date: "2026-11-01", potId: id(40), amount: TL(20_000), movementId: null }],
};

const today = "2026-12-15";
const r = monthReport({ month: "2026-12", today, expenses, categories, ledger, accountId: A });

describe("monthReport", () => {
  it("harcama toplamları, fark ve bütçe; gelecekteki kayıt sayılmaz", () => {
    expect(r.partial).toBe(true);
    expect(r.total).toBe(TL(11_500));
    expect(r.prevTotal).toBe(TL(12_000));
    expect(r.diff).toBe(TL(-500));
    expect(r.change).toBeCloseTo(-500 / 12_000, 10);
    expect(r.budget).toBe(TL(14_000));
    expect(r.budgetRatio).toBeCloseTo(11_500 / 14_000, 10);
    expect(r.categories.map((c) => c.name)).toEqual(["Market", "Eğlence", "Yeme-içme"]);
  });

  it("öne çıkanlar: en çok artan, en çok azalan, yeni kategori", () => {
    expect(r.highlights.map((h) => [h.kind, h.name, h.diff])).toEqual([
      ["up", "Market", TL(2_000)],
      ["down", "Yeme-içme", TL(-2_000)],
      ["new", "Eğlence", TL(1_500)],
    ]);
  });

  it("önceki ay boşsa öne çıkan yok", () => {
    const oct = monthReport({ month: "2026-10", today, expenses, categories, ledger, accountId: A });
    expect(oct.highlights).toEqual([]);
    expect(diffSentence(oct)).toBeNull();
  });

  it("son 6 ay ve ortalama (harcaması olan aylar)", () => {
    expect(r.history.map((h) => h.month)).toEqual(["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"]);
    expect(r.history.map((h) => h.total / 100)).toEqual([0, 0, 0, 6_000, 12_000, 11_500]);
    expect(r.historyAverage).toBe(Math.round(TL(29_500) / 3));
  });

  it("tasarruf oranı = net yatırım ÷ (net yatırım + harcama)", () => {
    expect(r.deposited).toBe(TL(8_000));
    expect(r.withdrawn).toBe(TL(2_000));
    expect(r.savingsRate).toBeCloseTo(6_000 / (6_000 + 11_500), 10);
    // Net yatırım ≤ 0 → %0
    const neg = monthReport({
      month: "2026-12",
      today,
      expenses,
      categories,
      ledger: { ...ledger, movements: [{ type: "withdraw", id: id(22), date: "2026-12-01", accountId: A, amount: TL(1), potId: null }] },
      accountId: A,
    });
    expect(neg.savingsRate).toBe(0);
    // Hiç veri yok → null
    expect(monthReport({ month: "2026-12", today, expenses: [], categories, ledger: empty, accountId: A }).savingsRate).toBeNull();
  });

  it("varlık değişimi = ay sonu − ay başı net varlık", () => {
    expect(netWorthAt(ledger, A, "2026-11-30")).toBe(TL(103_000 + 31_000));
    expect(netWorthAt(ledger, A, "2026-12-15")).toBe(TL(110_000 + 32_000));
    expect(r.assetChange).toBe(TL(142_000 - 134_000));
    // İlk bakiye girişinden önce bilinmez
    expect(netWorthAt(ledger, A, "2026-10-01")).toBeNull();
    // O güne kadar fiyat yoksa altın maliyetinden: 31 Ekim'de 10 g × ₺3.000
    expect(netWorthAt(ledger, A, "2026-10-31")).toBe(TL(100_000 + 30_000));
  });

  it("kâr payı, yıllık oran, altın ve kumbaralar", () => {
    // 103.000 → 110.000, +8.000 −2.000 akış: kâr 1.000
    expect(r.profit).toBe(TL(1_000));
    expect(r.annualRate).toBeGreaterThan(0);
    expect(r.gold).toEqual({ grams: 10, value: TL(32_000), pricePerGram: TL(3_200) });
    expect(r.pots).toHaveLength(1);
    expect(r.pots[0]!.progress).toBeCloseTo(0.4, 10);
  });
});

describe("diffSentence", () => {
  it("az / fazla / aynı", () => {
    expect(diffSentence(r)).toBe("Kasım'dan ₺500 az");
    expect(diffSentence({ month: "2026-12", diff: TL(1_850), prevTotal: 1 })).toBe("Kasım'dan ₺1.850 fazla");
    expect(diffSentence({ month: "2026-12", diff: 0, prevTotal: 1 })).toBe("Kasım ile aynı");
  });
});

describe("claudeSummary", () => {
  const text = claudeSummary(r);

  it("ana rakamları içerir", () => {
    expect(text).toContain("Aralık 2026 kişisel finans özeti (ay devam ediyor");
    expect(text).toContain("Toplam: ₺11.500; önceki ay ₺12.000");
    expect(text).toContain("Market: ₺9.000 (önceki ay ₺7.000)");
    expect(text).toContain("Tasarruf oranı: %34");
    expect(text).toContain("Net varlık değişimi: +₺8.000");
    expect(text).toContain("Altın: 10 g, değeri ₺32.000 (gram ₺3.200)");
    expect(text).toContain("Kumbara 1 (birikim): ₺20.000 / ₺50.000, %40");
  });

  it("isim, not ve gün tarihi sızdırmaz", () => {
    expect(text).not.toContain("Ayşe");
    expect(text).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    expect(text).not.toMatch(/\b\d{1,2} (Oca|Şub|Mar|Nis|May|Haz|Tem|Ağu|Eyl|Eki|Kas|Ara)\b/);
  });
});
