import { describe, expect, it } from "vitest";
import { formatPercent, formatTL } from "./money";
import {
  accountFlows,
  balanceOn,
  estimateBalance,
  modifiedDietz,
  monthlyProfit,
  periods,
  realizedAnnualRate,
  type Flow,
  type Snapshot,
} from "./returns";
import type { Movement } from "./schemas";

const TL = (n: number) => Math.round(n * 100);

// Belgedeki kabul örneği
const B0: Snapshot = { date: "2026-11-01", balance: TL(216_700) };
const B1: Snapshot = { date: "2026-12-01", balance: TL(226_150) };
const flows: Flow[] = [
  { date: "2026-11-15", amount: TL(5_000) },
  { date: "2026-11-28", amount: TL(-2_400) },
];

describe("modifiedDietz", () => {
  it("kabul örneği: P = ₺6.850, r = 0,03126, yıllık ≈ %45,4", () => {
    const p = modifiedDietz(B0, B1, flows);
    expect(p.days).toBe(30);
    expect(p.profit).toBe(TL(6_850));
    expect(formatTL(p.profit)).toBe("₺6.850");
    expect(p.rate).toBeCloseTo(0.03126, 5);
    expect(p.annualRate).toBeCloseTo(0.454, 3);
    expect(formatPercent(p.annualRate!)).toBe("%45,4");
  });

  it("akışı olmayan dönemde basit getiriye (P ÷ B₀) eşit", () => {
    const p = modifiedDietz(B0, { date: "2026-12-01", balance: TL(222_000) }, []);
    expect(p.profit).toBe(TL(5_300));
    expect(p.rate).toBe(TL(5_300) / TL(216_700));
  });

  it("d₀ günündeki akışı saymaz, d₁ günündekini ağırlık 0 ile sayar", () => {
    const onStart = modifiedDietz(B0, B1, [{ date: "2026-11-01", amount: TL(1_000) }]);
    expect(onStart.netFlow).toBe(0);

    const onEnd = modifiedDietz(B0, B1, [{ date: "2026-12-01", amount: TL(1_000) }]);
    expect(onEnd.netFlow).toBe(TL(1_000));
    expect(onEnd.profit).toBe(TL(226_150 - 216_700 - 1_000));
    // Ağırlık 0: payda yalnızca B₀
    expect(onEnd.rate).toBe(onEnd.profit / B0.balance);
  });

  it("dönem dışındaki akışları yok sayar", () => {
    const withOutside = modifiedDietz(B0, B1, [...flows, { date: "2026-12-05", amount: TL(9_999) }]);
    expect(withOutside).toEqual(modifiedDietz(B0, B1, flows));
  });

  it("payda sıfır ya da negatifse oran yok", () => {
    const p = modifiedDietz({ date: "2026-11-01", balance: 0 }, { date: "2026-11-11", balance: TL(100) }, []);
    expect(p.rate).toBeNull();
    expect(p.annualRate).toBeNull();
    expect(p.dailyRate).toBeNull();
  });

  it("sıfır günlük dönemi reddeder", () => {
    expect(() => modifiedDietz(B0, B0, [])).toThrow();
  });

  it("günlük oran dönem oranıyla tutarlı: (1+g)^D = 1+r", () => {
    const p = modifiedDietz(B0, B1, flows);
    expect(Math.pow(1 + p.dailyRate!, p.days)).toBeCloseTo(1 + p.rate!, 12);
  });
});

describe("periods", () => {
  const snaps: Snapshot[] = [
    { date: "2026-09-01", balance: TL(200_000) },
    { date: "2026-10-01", balance: TL(205_000) },
    B0,
    B1,
  ];
  const baseFlows: Flow[] = [{ date: "2026-10-20", amount: TL(4_000) }, ...flows];

  it("her ardışık giriş çifti için bir dönem üretir", () => {
    const ps = periods(snaps, baseFlows);
    expect(ps.map((p) => [p.start, p.end])).toEqual([
      ["2026-09-01", "2026-10-01"],
      ["2026-10-01", "2026-11-01"],
      ["2026-11-01", "2026-12-01"],
    ]);
  });

  it("yeni bir akış geçmiş dönemlerin oranını bozmaz; yalnızca ilgili dönem değişir", () => {
    const before = periods(snaps, baseFlows);
    const after = periods(snaps, [...baseFlows, { date: "2026-11-20", amount: TL(-1_500) }]);
    expect(after[0]).toEqual(before[0]);
    expect(after[1]).toEqual(before[1]);
    expect(after[2]).not.toEqual(before[2]);
  });

  it("aynı gün iki giriş varsa sonuncusu geçerli, sıralama girdiden bağımsız", () => {
    const ps = periods([B1, B0, { date: "2026-12-01", balance: TL(226_000) }], flows);
    expect(ps).toHaveLength(1);
    expect(ps[0]!.endBalance).toBe(TL(226_000));
  });

  it("gerçekleşen yıllık = son dönemin yıllık oranı", () => {
    expect(realizedAnnualRate(snaps, baseFlows)).toBe(periods(snaps, baseFlows).at(-1)!.annualRate);
    expect(realizedAnnualRate([B0], [])).toBeNull();
  });
});

describe("accountFlows", () => {
  const A = "00000000-0000-4000-8000-00000000000a";
  const G = "00000000-0000-4000-8000-00000000000b";
  const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  const ms: Movement[] = [
    { type: "deposit", id: id(1), date: "2026-11-02", accountId: A, amount: 100, potId: null },
    { type: "withdraw", id: id(2), date: "2026-11-03", accountId: A, amount: 40, potId: null },
    { type: "transfer", id: id(3), date: "2026-11-04", fromAccountId: A, toAccountId: G, amount: 30 },
    { type: "transfer", id: id(4), date: "2026-11-05", fromAccountId: G, toAccountId: A, amount: 20 },
    { type: "deposit", id: id(5), date: "2026-11-06", accountId: G, amount: 999, potId: null },
  ];

  it("hesap açısından işaretler: yatırma ve gelen +, çekme ve giden −", () => {
    expect(accountFlows(ms, A).map((f) => f.amount)).toEqual([100, -40, -30, 20]);
    expect(accountFlows(ms, G).map((f) => f.amount)).toEqual([30, -20, 999]);
  });
});

describe("estimateBalance", () => {
  it("hiç giriş yoksa boş", () => {
    expect(estimateBalance([], flows, "2026-12-10")).toEqual({ status: "empty" });
  });

  it("tek girişte oran yok: bakiye + akışlar, birikim eklenmez", () => {
    const e = estimateBalance([B0], flows, "2026-12-10");
    expect(e.status).toBe("noRate");
    if (e.status !== "noRate") return;
    expect(e.balance).toBe(TL(216_700 + 5_000 - 2_400));
  });

  it("bugün giriş yapıldıysa tam değer", () => {
    const e = estimateBalance([B0, B1], flows, "2026-12-01");
    expect(e.status).toBe("exact");
    if (e.status !== "exact") return;
    expect(e.balance).toBe(B1.balance);
  });

  it("son girişten bugüne son dönemin günlük oranıyla ilerler", () => {
    const g = modifiedDietz(B0, B1, flows).dailyRate!;
    const e = estimateBalance([B0, B1], flows, "2026-12-11");
    expect(e.status).toBe("estimated");
    if (e.status !== "estimated") return;
    expect(e.dailyRate).toBe(g);
    expect(e.balance).toBe(Math.round(B1.balance * Math.pow(1 + g, 10)));
  });

  it("aradaki akışı kendi gününde ekler, sonraki günlerde onu da büyütür", () => {
    const g = modifiedDietz(B0, B1, flows).dailyRate!;
    const extra: Flow[] = [...flows, { date: "2026-12-04", amount: TL(10_000) }];
    const e = estimateBalance([B0, B1], extra, "2026-12-06");
    if (e.status !== "estimated") throw new Error(e.status);
    let b = B1.balance;
    for (let d = 2; d <= 6; d++) b = b * (1 + g) + (d === 4 ? TL(10_000) : 0);
    expect(e.balance).toBe(Math.round(b));
  });

  it("bugünden sonraki giriş ve akışları yok sayar", () => {
    const e = estimateBalance([B0, B1], [...flows, { date: "2026-12-20", amount: TL(50_000) }], "2026-11-20");
    expect(e.status).toBe("noRate");
    if (e.status !== "noRate") return;
    expect(e.balance).toBe(TL(216_700 + 5_000));
  });

  it("sonuç tam sayı kuruş", () => {
    const e = estimateBalance([B0, B1], flows, "2027-03-17");
    if (e.status !== "estimated") throw new Error(e.status);
    expect(Number.isInteger(e.balance)).toBe(true);
  });
});

describe("balanceOn", () => {
  it("iki giriş arasında o dönemin oranıyla ilerler", () => {
    const g = modifiedDietz(B0, B1, flows).dailyRate!;
    // 1 Kas → 10 Kas, arada akış yok
    expect(balanceOn([B0, B1], flows, "2026-11-10")).toBe(Math.round(B0.balance * Math.pow(1 + g, 9)));
  });

  it("ilk girişten önce null", () => {
    expect(balanceOn([B0, B1], flows, "2026-10-31")).toBeNull();
  });
});

describe("monthlyProfit", () => {
  // Ay sonlarında girilmiş bakiyeler
  const s: Snapshot[] = [
    { date: "2026-10-31", balance: TL(216_700) },
    { date: "2026-11-30", balance: TL(226_150) },
    { date: "2026-12-31", balance: TL(229_000) },
  ];
  const f: Flow[] = [
    { date: "2026-11-15", amount: TL(5_000) },
    { date: "2026-11-28", amount: TL(-2_400) },
    { date: "2026-12-10", amount: TL(-4_000) },
  ];

  it("ay sonu − ay başı − ay içi akışlar; çekim getiriden düşülmez, ayrı verilir", () => {
    const m = monthlyProfit(s, f, "2026-11", "2027-01-05")!;
    expect(m.startBalance).toBe(TL(216_700));
    expect(m.endBalance).toBe(TL(226_150));
    expect(m.deposited).toBe(TL(5_000));
    expect(m.withdrawn).toBe(TL(2_400));
    expect(m.profit).toBe(TL(6_850));
    expect(m.estimated).toBe(false);
  });

  it("aylar boşluksuz yan yana gelir: aylık kâr paylarının toplamı = toplam kâr", () => {
    const nov = monthlyProfit(s, f, "2026-11", "2027-01-05")!;
    const dec = monthlyProfit(s, f, "2026-12", "2027-01-05")!;
    const total = TL(229_000) - TL(216_700) - (TL(5_000) - TL(2_400) - TL(4_000));
    expect(nov.profit + dec.profit).toBe(total);
  });

  it("cari ayda bugüne kadar, tahminle hesaplar", () => {
    const m = monthlyProfit(s.slice(0, 2), f, "2026-12", "2026-12-17")!;
    expect(m.estimated).toBe(true);
    expect(m.withdrawn).toBe(TL(4_000));
    expect(m.profit).toBeGreaterThan(0);
  });

  it("ilk giriş ayın içindeyse ay o girişten başlar", () => {
    const m = monthlyProfit([B0, B1], flows, "2026-11", "2026-12-17")!;
    expect(m.partial).toBe(true);
    expect(m.startBalance).toBe(B0.balance);
    expect(m.deposited).toBe(TL(5_000));
  });

  it("veri yoksa ya da ay gelecekteyse null", () => {
    expect(monthlyProfit([], f, "2026-11", "2026-12-17")).toBeNull();
    expect(monthlyProfit(s, f, "2027-02", "2026-12-17")).toBeNull();
  });
});
