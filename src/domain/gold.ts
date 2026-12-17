import { firstDayOfMonth, type Day, type MonthKey } from "./dates";
import type { Kurus } from "./money";
import type { GoldPrice, GoldTrade } from "./schemas";

/** Gram toplamlarında kayan nokta kırıntısı olmasın: 0,1 mg hassasiyet. */
export function roundGrams(g: number): number {
  const r = Math.round(g * 10_000) / 10_000;
  return r === 0 ? 0 : r; // -0'ı temizle
}

export type GoldPosition = {
  grams: number;
  /** Ağırlıklı ortalama maliyet, kuruş/gram (ondalıklı). Elde altın yoksa 0. */
  avgCost: number;
  /** Eldeki altının toplam maliyeti, kuruş. */
  costBasis: Kurus;
  /** Satışlardan gerçekleşen kâr (zararda negatif), kuruş. */
  realizedProfit: Kurus;
};

type TradeLike = Pick<GoldTrade, "date" | "grams" | "pricePerGram">;

/** Tarih sırası; aynı gün alımlar satışlardan önce işlenir. Dizi sırası korunur. */
function ordered<T extends TradeLike>(trades: readonly T[]): T[] {
  return [...trades].sort((a, b) => (a.date !== b.date ? (a.date < b.date ? -1 : 1) : Math.sign(b.grams) - Math.sign(a.grams)));
}

/**
 * Altın pozisyonu.
 * - Miktar = gramların toplamı.
 * - Ortalama maliyet ağırlıklıdır; alımda güncellenir, satışta değişmez.
 * - Gerçekleşen kâr = satılan gram × (satış fiyatı − ortalama maliyet).
 * Eldekinden fazla satış varsa (veri tutarsızsa) satış eldeki kadar sayılır;
 * yazmadan önce `findOversell` ile engellenmelidir.
 */
export function goldPosition(trades: readonly TradeLike[], upTo?: Day): GoldPosition {
  let grams = 0;
  let avgCost = 0;
  let realized = 0;

  for (const t of ordered(trades)) {
    if (upTo !== undefined && t.date > upTo) break;
    if (t.grams > 0) {
      avgCost = (avgCost * grams + t.pricePerGram * t.grams) / (grams + t.grams);
      grams = roundGrams(grams + t.grams);
    } else {
      const sold = Math.min(-t.grams, grams);
      realized += sold * (t.pricePerGram - avgCost);
      grams = roundGrams(grams - sold);
      if (grams === 0) avgCost = 0;
    }
  }

  return {
    grams,
    avgCost,
    costBasis: Math.round(grams * avgCost),
    realizedProfit: Math.round(realized),
  };
}

/** İşlem sırasında eldekinden fazla satılan ilk işlemi döner; yoksa null. */
export function findOversell<T extends TradeLike>(trades: readonly T[]): T | null {
  let grams = 0;
  for (const t of ordered(trades)) {
    const next = roundGrams(grams + t.grams);
    if (next < 0) return t;
    grams = next;
  }
  return null;
}

/** Bir güne kadar (dahil) girilmiş son fiyat. */
export function latestPrice(prices: readonly GoldPrice[], onOrBefore: Day): GoldPrice | null {
  let best: GoldPrice | null = null;
  for (const p of prices) {
    if (p.date > onOrBefore) continue;
    if (!best || p.date >= best.date) best = p;
  }
  return best;
}

/** Değer = miktar × gram fiyatı. */
export function goldValue(grams: number, pricePerGram: Kurus): Kurus {
  return Math.round(grams * pricePerGram);
}

/** Gerçekleşmemiş kâr = miktar × (son fiyat − ortalama maliyet). */
export function unrealizedProfit(position: GoldPosition, pricePerGram: Kurus): Kurus {
  return Math.round(position.grams * (pricePerGram - position.avgCost));
}

/**
 * "Bu ay" değişimi: bugüne kadarki son fiyatın, ay başındaki (ayın 1'i ya da
 * öncesindeki son) fiyata oranla farkı. Taban fiyat yoksa null.
 */
export function monthPriceChange(prices: readonly GoldPrice[], month: MonthKey, today: Day): number | null {
  const last = latestPrice(prices, today);
  const base = latestPrice(prices, firstDayOfMonth(month));
  if (!last || !base) return null;
  return last.pricePerGram / base.pricePerGram - 1;
}

/** Kâr payı ↔ altın aktarımında TL tutarı: gram × fiyat. */
export function transferAmount(grams: number, pricePerGram: Kurus): Kurus {
  return Math.round(grams * pricePerGram);
}
