import type { Kurus } from "./money";

/** Hedef dağılım. v1'de hisse yok; çubukta yalnızca altın hedefi işaretlenir. */
export const TARGET_ALLOCATION = { gold: 0.35, equity: 0.5, sukukCash: 0.15 } as const;

export type NetWorth = {
  total: Kurus;
  profitShare: Kurus;
  gold: Kurus;
  /** Payların oranı (0–1). Toplam 0 ise ikisi de 0. */
  share: { profitShare: number; gold: number };
};

/** Net varlık = tahmini kâr payı bakiyesi + altın değeri. */
export function netWorth(profitShareBalance: Kurus, goldValue: Kurus): NetWorth {
  const total = profitShareBalance + goldValue;
  return {
    total,
    profitShare: profitShareBalance,
    gold: goldValue,
    share: total > 0 ? { profitShare: profitShareBalance / total, gold: goldValue / total } : { profitShare: 0, gold: 0 },
  };
}
