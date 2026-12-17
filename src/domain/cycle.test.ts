import { describe, expect, it } from "vitest";
import { inPeriod, isValidCutoff, periodOf, periodRange, periodStartDay } from "./cycle";

describe("harcama dönemi", () => {
  it("takvim ayı (kesim yok)", () => {
    expect(periodRange("2026-02")).toEqual({ from: "2026-02-01", to: "2026-02-28" });
    expect(periodOf("2026-12-31")).toBe("2026-12");
  });

  it("kesim 14: Aralık dönemi 15 Kas – 14 Ara; yıl geçişi", () => {
    expect(periodRange("2026-12", 14)).toEqual({ from: "2026-11-15", to: "2026-12-14" });
    expect(periodRange("2027-01", 14)).toEqual({ from: "2026-12-15", to: "2027-01-14" });
    expect(periodOf("2026-12-14", 14)).toBe("2026-12");
    expect(periodOf("2026-12-15", 14)).toBe("2027-01");
    expect(periodOf("2026-12-31", 14)).toBe("2027-01");
  });

  it("kesim 28 ve Şubat; dönemler boşluksuz ve çakışmasız", () => {
    expect(periodRange("2026-03", 28)).toEqual({ from: "2026-03-01", to: "2026-03-28" });
    for (const c of [0, 1, 14, 28]) {
      for (const m of ["2026-01", "2026-02", "2026-03", "2026-12"]) {
        const cur = periodRange(m, c);
        const next = periodRange(m === "2026-12" ? "2027-01" : `2026-${String(Number(m.slice(5)) + 1).padStart(2, "0")}`, c);
        const d = new Date(cur.to + "T00:00:00Z");
        d.setUTCDate(d.getUTCDate() + 1);
        expect(next.from).toBe(d.toISOString().slice(0, 10));
        expect(periodOf(cur.from, c)).toBe(m);
        expect(periodOf(cur.to, c)).toBe(m);
      }
    }
  });

  it("dönem süzgeci, başlangıç günü ve doğrulama", () => {
    const rows = [{ date: "2026-11-14" }, { date: "2026-11-15" }, { date: "2026-12-14" }, { date: "2026-12-15" }];
    expect(inPeriod(rows, "2026-12", 14).map((r) => r.date)).toEqual(["2026-11-15", "2026-12-14"]);
    expect(periodStartDay(0)).toBe(1);
    expect(periodStartDay(14)).toBe(15);
    expect(isValidCutoff(14)).toBe(true);
    expect(isValidCutoff(29)).toBe(false);
    expect(isValidCutoff(1.5)).toBe(false);
  });
});
