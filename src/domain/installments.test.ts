import { describe, expect, it } from "vitest";
import { installmentDates, installmentLabel, splitInstallments } from "./installments";

describe("taksit bölme", () => {
  it("eşit böler, artık kuruş ilk taksite gider, toplam korunur", () => {
    expect(splitInstallments(1_200_000, 6)).toEqual([200_000, 200_000, 200_000, 200_000, 200_000, 200_000]);
    expect(splitInstallments(100_000, 3)).toEqual([33_334, 33_333, 33_333]);
    for (const [t, n] of [[999_99, 7], [1, 1], [12_345_67, 12]] as const) {
      expect(splitInstallments(t, n).reduce((a, b) => a + b, 0)).toBe(t);
    }
  });
  it("geçersiz girdiyi reddeder", () => {
    expect(() => splitInstallments(0, 3)).toThrow();
    expect(() => splitInstallments(100, 0)).toThrow();
    expect(() => splitInstallments(100, 37)).toThrow();
    expect(() => splitInstallments(2, 3)).toThrow();
  });
});

describe("taksit tarihleri", () => {
  it("ilki alışveriş günü, sonrakiler izleyen ayların 1'i; yıl geçişi dahil", () => {
    expect(installmentDates("2026-11-20", 4)).toEqual(["2026-11-20", "2026-12-01", "2027-01-01", "2027-02-01"]);
    expect(installmentDates("2026-12-17", 1)).toEqual(["2026-12-17"]);
    // Kesim 14: 17 Ara Ocak dönemindedir; sonrakiler Şubat, Mart dönemlerinin başı (15 Oca, 15 Şub).
    expect(installmentDates("2026-12-17", 3, 14)).toEqual(["2026-12-17", "2027-01-15", "2027-02-15"]);
  });
  it("etiket", () => {
    expect(installmentLabel({ index: 2, count: 6 })).toBe("Taksit 2/6");
  });
});
