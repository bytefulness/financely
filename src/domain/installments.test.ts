import { describe, expect, it } from "vitest";
import { installmentDates, installmentLabel, installmentSpanLabel, planProgress, splitInstallments } from "./installments";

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
  it("ilki alışveriş günü, sonrakiler izleyen ayların aynı günü; yıl geçişi dahil", () => {
    expect(installmentDates("2026-11-20", 4)).toEqual(["2026-11-20", "2026-12-20", "2027-01-20", "2027-02-20"]);
    expect(installmentDates("2026-12-17", 1)).toEqual(["2026-12-17"]);
  });
  it("kısa ayda ayın son günü", () => {
    expect(installmentDates("2027-01-31", 3)).toEqual(["2027-01-31", "2027-02-28", "2027-03-31"]);
  });
  it("kesim gününde her taksit bir sonraki ekstre dönemine düşer", () => {
    // Kesim 28: 17 Ara Aralık döneminde; 17 Oca Ocak (29 Ara–28 Oca), 17 Şub Şubat dönemi.
    expect(installmentDates("2026-12-17", 3, 28)).toEqual(["2026-12-17", "2027-01-17", "2027-02-17"]);
    // Kesim 14: 17 Ara Ocak döneminde; 17 Oca Şubat (15 Oca–14 Şub).
    expect(installmentDates("2026-12-17", 3, 14)).toEqual(["2026-12-17", "2027-01-17", "2027-02-17"]);
    // Kesim 28, 31 Oca Şubat döneminde: 28 Şub de Şubat'ta kalırdı, Mart'ın başına (1 Mar) çekilir.
    expect(installmentDates("2027-01-31", 3, 28)).toEqual(["2027-01-31", "2027-03-01", "2027-03-31"]);
  });
  it("etiket", () => {
    expect(installmentLabel({ index: 2, count: 6 })).toBe("Taksit 2/6");
  });
});

describe("taksit planının ayları ve durumu", () => {
  it("ekstre dönemleriyle başlangıç → bitiş; bir yıldan uzak bitiş yılıyla", () => {
    // Kesim 28: 17 Ara Aralık döneminde, 3 taksit Şubat'ta biter.
    expect(installmentSpanLabel("2026-12-17", 3, "2026-12-29", 28)).toBe("Aralık → Şubat");
    // Kesim 14: 17 Ara Ocak dönemindedir.
    expect(installmentSpanLabel("2026-12-17", 3, "2026-12-29", 14)).toBe("Ocak → Mart");
    expect(installmentSpanLabel("2026-12-17", 12, "2026-12-29")).toBe("Aralık → Kasım");
    expect(installmentSpanLabel("2026-12-17", 24, "2026-12-29")).toBe("Aralık → Kasım 2028");
  });
  it("günü gelen taksitler ödendi sayılır, kalan tutar ve bitiş", () => {
    const rows = [
      { date: "2026-12-17", amount: 1_833_334 },
      { date: "2027-01-17", amount: 1_833_333 },
      { date: "2027-02-17", amount: 1_833_333 },
    ];
    expect(planProgress(rows, "2026-12-29", 28)).toEqual({ paid: 1, count: 3, remaining: 3_666_666, done: false, endLabel: "Şubat'ta biter" });
    expect(planProgress(rows, "2027-02-17", 28)).toMatchObject({ paid: 3, remaining: 0, done: true, endLabel: "Şubat'ta bitti" });
  });
});
