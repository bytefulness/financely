import type { Kurus } from "./money";

/** Hedef dağılım. v1'de hisse yok; çubukta yalnızca altın hedefi işaretlenir. */
export const TARGET_ALLOCATION = { gold: 0.35, equity: 0.5, sukukCash: 0.15 } as const;

export type NetWorth = {
  total: Kurus;
  profitShare: Kurus;
  gold: Kurus;
  cash: Kurus;
  /** Payların oranı (0–1). Toplam 0 ise hepsi 0. */
  share: { profitShare: number; gold: number; cash: number };
};

/** Net varlık = tahmini kâr payı bakiyesi + altın değeri + cüzdandaki nakit (eksi sayılmaz). */
export function netWorth(profitShareBalance: Kurus, goldValue: Kurus, cash: Kurus = 0): NetWorth {
  const c = Math.max(0, cash);
  const total = profitShareBalance + goldValue + c;
  return {
    total,
    profitShare: profitShareBalance,
    gold: goldValue,
    cash: c,
    share:
      total > 0
        ? { profitShare: profitShareBalance / total, gold: goldValue / total, cash: c / total }
        : { profitShare: 0, gold: 0, cash: 0 },
  };
}
