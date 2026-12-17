import { describe, expect, it } from "vitest";
import {
  PotInvariantError,
  assertPots,
  checkPots,
  forecastMonths,
  planWithdrawal,
  potBalance,
  potBalances,
  potProgress,
  unallocated,
  validateWithdrawalSplit,
  reachesTarget,
} from "./pots";

const TL = (n: number) => Math.round(n * 100);
const a = (potId: string, tl: number, date = "2026-12-01") => ({ potId, amount: TL(tl), date });

const allocations = [a("tatil", 10_000), a("araba", 25_000), a("tatil", 5_000), a("tatil", -3_000)];

describe("bakiyeler", () => {
  it("kumbara tutarı = ayırmaların toplamı", () => {
    expect(potBalance(allocations, "tatil")).toBe(TL(12_000));
    expect(potBalances(allocations).get("araba")).toBe(TL(25_000));
  });

  it("ayrılmamış = hesap bakiyesi − kumbaraların toplamı", () => {
    expect(unallocated(TL(50_000), allocations)).toBe(TL(13_000));
  });

  it("kumbara ilerlemesi 0–1 aralığında", () => {
    expect(potProgress(TL(5_000), TL(20_000))).toBe(0.25);
    expect(potProgress(TL(25_000), TL(20_000))).toBe(1);
    expect(potProgress(TL(-1), TL(20_000))).toBe(0);
  });
});

describe("değişmez kural", () => {
  it("toplam bakiyeye eşitse geçerli", () => {
    expect(checkPots(TL(37_000), allocations)).toBeNull();
  });

  it("kumbaralar toplamını bakiyenin üstüne çıkaran yazma reddedilir", () => {
    expect(checkPots(TL(36_999.99), allocations)).toEqual({
      kind: "exceedsBalance",
      allocated: TL(37_000),
      balance: TL(36_999.99),
    });
    expect(() => assertPots(TL(30_000), allocations)).toThrow(PotInvariantError);
  });

  it("eksiye düşen kumbara reddedilir", () => {
    const v = checkPots(TL(100_000), [...allocations, a("araba", -25_001)]);
    expect(v).toEqual({ kind: "negativePot", potId: "araba", balance: TL(-1) });
  });
});

describe("çekim", () => {
  it("ayrılmamış bakiyeye sığıyorsa kumbaralara dokunulmaz", () => {
    expect(planWithdrawal(TL(5_000), TL(13_000))).toEqual({ fromUnallocated: TL(5_000), shortfall: 0 });
    expect(planWithdrawal(TL(13_000), TL(13_000))).toEqual({ fromUnallocated: TL(13_000), shortfall: 0 });
  });

  it("sığmıyorsa eksik kalan kısım kumbaralardan sorulur", () => {
    expect(planWithdrawal(TL(20_000), TL(13_000))).toEqual({ fromUnallocated: TL(13_000), shortfall: TL(7_000) });
  });

  it("ayrılmamış bakiye eksideyse hepsi kumbaralardan", () => {
    expect(planWithdrawal(TL(1_000), TL(-500))).toEqual({ fromUnallocated: 0, shortfall: TL(1_000) });
  });

  const balances = potBalances(allocations);

  it("kumbara dağılımı eksik kalan tutara eşit olmalı", () => {
    expect(validateWithdrawalSplit(TL(7_000), [{ potId: "tatil", amount: TL(7_000) }], balances)).toBeNull();
    expect(
      validateWithdrawalSplit(TL(7_000), [{ potId: "tatil", amount: TL(2_000) }, { potId: "araba", amount: TL(5_000) }], balances),
    ).toBeNull();
    expect(validateWithdrawalSplit(TL(7_000), [{ potId: "tatil", amount: TL(6_000) }], balances)).toMatch(/eşit/);
  });

  it("kumbaradan içindekinden fazlası düşülemez", () => {
    expect(validateWithdrawalSplit(TL(13_000), [{ potId: "tatil", amount: TL(13_000) }], balances)).toMatch(/fazla/);
  });

  it("sıfır, negatif ya da tekrarlı seçim reddedilir", () => {
    expect(validateWithdrawalSplit(0, [{ potId: "tatil", amount: 0 }], balances)).toMatch(/sıfırdan büyük/);
    expect(
      validateWithdrawalSplit(TL(2), [{ potId: "tatil", amount: TL(1) }, { potId: "tatil", amount: TL(1) }], balances),
    ).toMatch(/birden fazla/);
  });
});

describe("forecastMonths", () => {
  const history = [
    a("p", 30_000, "2026-08-10"), // pencere dışı
    a("p", 6_000, "2026-10-05"),
    a("p", 6_000, "2026-11-05"),
    a("p", 6_000, "2026-12-05"),
  ];

  it("kalan ÷ son 3 ayın ortalama net ayrıması, yukarı yuvarlanır", () => {
    // mevcut 48.000, kalan 52.000, ortalama 6.000 → 8,67 → 9 ay
    expect(forecastMonths(TL(100_000), history, "2026-12-17")).toBe(9);
  });

  it("hedefe ulaşıldıysa 0", () => {
    expect(forecastMonths(TL(48_000), history, "2026-12-17")).toBe(0);
  });

  it("ortalama sıfır ya da negatifse tahmin yok", () => {
    expect(forecastMonths(TL(100_000), [a("p", 30_000, "2026-08-10")], "2026-12-17")).toBeNull();
    expect(forecastMonths(TL(100_000), [...history, a("p", -20_000, "2026-12-10")], "2026-12-17")).toBeNull();
  });
});

describe("hedefe ulaşma", () => {
  it("yalnızca hedefi ilk geçen eklemede", () => {
    expect(reachesTarget(90_000, 100_000, 100_000)).toBe(true);
    expect(reachesTarget(90_000, 120_000, 100_000)).toBe(true);
    expect(reachesTarget(100_000, 110_000, 100_000)).toBe(false);
    expect(reachesTarget(10_000, 20_000, 100_000)).toBe(false);
    expect(reachesTarget(0, 10, 0)).toBe(false);
  });
});
