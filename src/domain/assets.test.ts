import { describe, expect, it } from "vitest";
import { assetsView, type LedgerData } from "./assets";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const A = id(100);
const TL = (n: number) => Math.round(n * 100);

const ledger: LedgerData = {
  snapshots: [
    { id: id(1), accountId: A, date: "2026-11-01", balance: TL(216_700) },
    { id: id(2), accountId: A, date: "2026-12-01", balance: TL(226_150) },
  ],
  movements: [
    { type: "deposit", id: id(3), date: "2026-11-15", accountId: A, amount: TL(5_000), potId: id(9) },
    { type: "withdraw", id: id(4), date: "2026-11-28", accountId: A, amount: TL(2_400), potId: null },
  ],
  goldTrades: [{ id: id(5), date: "2026-10-01", grams: 22.5, pricePerGram: TL(1_100), movementId: null }],
  goldPrices: [
    { id: id(6), date: "2026-11-30", pricePerGram: TL(1_133) },
    { id: id(7), date: "2026-12-10", pricePerGram: TL(1_188) },
  ],
  pots: [{ id: id(9), name: "Tatil", kind: "saving", target: TL(30_000), style: "indigo", accountId: A, archived: false }],
  potAllocations: [{ id: id(8), date: "2026-11-15", potId: id(9), amount: TL(5_000), movementId: id(3) }],
};

describe("assetsView", () => {
  const v = assetsView(ledger, A, "2026-12-17");

  it("hesap: tahmini bakiye, yıllık oran, bu ayın kâr payı", () => {
    expect(v.account.estimate.status).toBe("estimated");
    expect(v.account.balance).toBeGreaterThan(TL(226_150));
    expect(v.account.annualRate).toBeCloseTo(0.454, 3);
    expect(v.account.month!.profit).toBeGreaterThan(0);
    expect(v.account.series.at(-1)).toMatchObject({ label: "today", value: v.account.balance });
  });

  it("altın: gram, son fiyat, değer, ay değişimi", () => {
    expect(v.gold.position.grams).toBe(22.5);
    expect(v.gold.value).toBe(TL(22.5 * 1_188));
    expect(v.gold.monthChange).toBeCloseTo(1_188 / 1_133 - 1, 10);
  });

  it("net varlık ve kumbaralar", () => {
    expect(v.worth.total).toBe(v.account.balance + v.gold.value);
    expect(v.pots[0]).toMatchObject({ balance: TL(5_000), progress: 1 / 6 });
    expect(v.unallocated).toBe(v.account.balance - TL(5_000));
  });

  it("tahminde bakiye aşağı yuvarlanır: serbest + kumbaralarda = ekrandaki bakiye", () => {
    for (const day of ["2026-12-02", "2026-12-09", "2026-12-17", "2026-12-31"]) {
      const x = assetsView(ledger, A, day);
      if (x.account.estimate.status !== "estimated") throw new Error("tahmin bekleniyordu");
      expect(x.account.balance).toBeLessThanOrEqual(x.account.estimate.balance);
      expect(x.account.balance % 100).toBe(0);
      expect(x.unallocated + x.allocated).toBe(x.account.balance);
    }
  });

  it("boş defter", () => {
    const e = assetsView({ snapshots: [], movements: [], goldTrades: [], goldPrices: [], pots: [], potAllocations: [] }, A, "2026-12-17");
    expect(e.account.hasSnapshot).toBe(false);
    expect(e.worth.total).toBe(0);
    expect(e.gold.price).toBeNull();
  });

  it("kumbaralar oluşturulma sırasıyla, arşivliler hariç", () => {
    const pot = (n: number, name: string, createdAt?: number, archived = false) => ({
      id: id(n), name, kind: "saving" as const, target: TL(1_000), style: "violet" as const, accountId: A, archived, createdAt,
    });
    const l: LedgerData = { ...ledger, pots: [pot(20, "Zeytin", 2), pot(21, "Arı", 3), pot(22, "Eski", 1, true), pot(23, "Çam"), pot(24, "Bal")] };
    expect(assetsView(l, A, "2026-12-17").pots.map((p) => p.name)).toEqual(["Bal", "Çam", "Zeytin", "Arı"]);
  });
});
