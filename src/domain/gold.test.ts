import { describe, expect, it } from "vitest";
import {
  findOversell,
  goldPosition,
  goldValue,
  latestPrice,
  monthPriceChange,
  roundGrams,
  transferAmount,
  unrealizedProfit,
} from "./gold";
import { netWorth } from "./portfolio";
import type { GoldPrice } from "./schemas";

const TL = (n: number) => Math.round(n * 100);
const t = (date: string, grams: number, priceTL: number) => ({ date, grams, pricePerGram: TL(priceTL) });

describe("goldPosition", () => {
  const buys = [t("2026-09-01", 10, 3_000), t("2026-10-01", 5, 3_300)];

  it("ortalama maliyet ağırlıklı ortalamadır", () => {
    const p = goldPosition(buys);
    expect(p.grams).toBe(15);
    expect(p.avgCost).toBe(TL(3_100));
    expect(p.costBasis).toBe(TL(46_500));
    expect(p.realizedProfit).toBe(0);
  });

  it("satış ortalama maliyeti değiştirmez, gerçekleşen kârı doğru hesaplar", () => {
    const p = goldPosition([...buys, t("2026-11-01", -6, 3_500)]);
    expect(p.grams).toBe(9);
    expect(p.avgCost).toBe(TL(3_100));
    expect(p.realizedProfit).toBe(TL(6 * (3_500 - 3_100)));
  });

  it("zararına satışta gerçekleşen kâr negatif", () => {
    expect(goldPosition([...buys, t("2026-11-01", -5, 2_900)]).realizedProfit).toBe(TL(-1_000));
  });

  it("satıştan sonraki alım ortalamayı kalan miktarla birlikte günceller", () => {
    const p = goldPosition([...buys, t("2026-11-01", -6, 3_500), t("2026-12-01", 1, 3_600)]);
    expect(p.grams).toBe(10);
    expect(p.avgCost).toBe((9 * TL(3_100) + TL(3_600)) / 10);
  });

  it("hepsi satılınca ortalama sıfırlanır, yeni alım tazeden başlar", () => {
    const p = goldPosition([...buys, t("2026-11-01", -15, 3_500), t("2026-12-01", 2, 3_700)]);
    expect(p.grams).toBe(2);
    expect(p.avgCost).toBe(TL(3_700));
    expect(p.realizedProfit).toBe(TL(15 * 400));
  });

  it("tarih sırasıyla işler; aynı gün alımı satıştan önce sayar", () => {
    const p = goldPosition([t("2026-11-01", -2, 3_500), t("2026-11-01", 5, 3_000)]);
    expect(p.grams).toBe(3);
    expect(p.realizedProfit).toBe(TL(2 * 500));
  });

  it("upTo gününden sonraki işlemleri yok sayar", () => {
    expect(goldPosition([...buys, t("2026-11-01", -6, 3_500)], "2026-10-15").grams).toBe(15);
  });

  it("kayan nokta kırıntısı bırakmaz", () => {
    expect(goldPosition([t("2026-01-01", 0.1, 3_000), t("2026-01-02", 0.2, 3_000)]).grams).toBe(0.3);
    expect(goldPosition([t("2026-01-01", 0.3, 3_000), t("2026-01-02", -0.1, 3_000), t("2026-01-03", -0.2, 3_000)]).grams).toBe(0);
    expect(Object.is(roundGrams(-0.00001), 0)).toBe(true);
  });
});

describe("findOversell", () => {
  it("eldekinden fazla satan ilk işlemi bulur", () => {
    const bad = t("2026-11-01", -11, 3_500);
    expect(findOversell([t("2026-10-01", 10, 3_000), bad])).toBe(bad);
    expect(findOversell([t("2026-10-01", 10, 3_000), t("2026-11-01", -10, 3_500)])).toBeNull();
  });
});

describe("değer ve kâr", () => {
  it("değer = miktar × son fiyat; gerçekleşmemiş kâr = miktar × (fiyat − ortalama)", () => {
    const p = goldPosition([t("2026-09-01", 10, 3_000), t("2026-10-01", 5, 3_300), t("2026-11-01", -6, 3_500)]);
    expect(goldValue(p.grams, TL(3_600))).toBe(TL(32_400));
    expect(unrealizedProfit(p, TL(3_600))).toBe(TL(9 * 500));
  });

  it("kesirli gramda kuruşa yuvarlar", () => {
    expect(goldValue(2.345, TL(3_456.78))).toBe(Math.round(2.345 * 345_678));
  });
});

describe("fiyatlar", () => {
  const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  const prices: GoldPrice[] = [
    { id: id(1), date: "2026-10-25", pricePerGram: TL(3_200) },
    { id: id(2), date: "2026-11-01", pricePerGram: TL(3_300) },
    { id: id(3), date: "2026-11-20", pricePerGram: TL(3_465) },
    { id: id(4), date: "2026-12-05", pricePerGram: TL(3_500) },
  ];

  it("bir güne kadarki son fiyat", () => {
    expect(latestPrice(prices, "2026-11-30")!.pricePerGram).toBe(TL(3_465));
    expect(latestPrice(prices, "2026-10-01")).toBeNull();
  });

  it("bu ay değişimi, ayın 1'indeki fiyata göre", () => {
    expect(monthPriceChange(prices, "2026-11", "2026-11-30")).toBeCloseTo(0.05, 10);
  });

  it("ayın 1'inde fiyat yoksa öncesindeki son fiyatı taban alır", () => {
    expect(monthPriceChange(prices, "2026-12", "2026-12-17")).toBeCloseTo(3_500 / 3_465 - 1, 10);
  });

  it("taban fiyat yoksa null", () => {
    expect(monthPriceChange(prices, "2026-10", "2026-10-31")).toBeNull();
  });
});

describe("aktarım", () => {
  it("kâr payından altına aktarım, aktarım anında net varlığı değiştirmez", () => {
    const price = TL(3_400);
    const grams = 2.5;
    const amount = transferAmount(grams, price);
    expect(amount).toBe(TL(8_500));

    const balance = TL(226_150);
    const trades = [t("2026-10-01", 10, 3_000)];
    const before = netWorth(balance, goldValue(goldPosition(trades).grams, price));
    const after = netWorth(
      balance - amount,
      goldValue(goldPosition([...trades, { date: "2026-12-01", grams, pricePerGram: price }]).grams, price),
    );
    expect(after.total).toBe(before.total);
    expect(after.gold - before.gold).toBe(amount);
  });
});
