import { describe, expect, it } from "vitest";
import { allPending, dueDate, firstMonth, MAX_PENDING, monthlyTotal, nextOccurrence, pendingOccurrences } from "./recurring";

const r = (day: number, startMonth: string, lastMonth: string | null = null) => ({ day, startMonth, lastMonth });

describe("düzenli ödeme takvimi", () => {
  it("vade günü kısa ayda ayın son günü olur", () => {
    expect(dueDate("2027-02", 31)).toBe("2027-02-28");
    expect(dueDate("2028-02", 30)).toBe("2028-02-29");
    expect(dueDate("2026-12", 5)).toBe("2026-12-05");
  });

  it("ilk ay: bu ayın vadesi geçtiyse gelecek ay", () => {
    expect(firstMonth(20, "2026-12-17")).toBe("2026-12");
    expect(firstMonth(17, "2026-12-17")).toBe("2026-12");
    expect(firstMonth(5, "2026-12-17")).toBe("2027-01");
  });

  it("bekleyenler vadesi gelen aylardır, son işlenen aydan sonra başlar", () => {
    expect(pendingOccurrences(r(5, "2026-10"), "2026-12-17")).toEqual([
      { month: "2026-10", date: "2026-10-05" },
      { month: "2026-11", date: "2026-11-05" },
      { month: "2026-12", date: "2026-12-05" },
    ]);
    expect(pendingOccurrences(r(5, "2026-10", "2026-11"), "2026-12-17")).toEqual([{ month: "2026-12", date: "2026-12-05" }]);
    expect(pendingOccurrences(r(20, "2026-10", "2026-11"), "2026-12-17")).toEqual([]);
    expect(pendingOccurrences(r(17, "2026-12"), "2026-12-17")).toHaveLength(1);
  });

  it("çok uzun aradan sonra en fazla MAX_PENDING ay bekler", () => {
    expect(pendingOccurrences(r(1, "2020-01"), "2026-12-17")).toHaveLength(MAX_PENDING);
  });

  it("sıradaki ödeme ve yıl geçişi", () => {
    expect(nextOccurrence(r(5, "2026-12", "2026-12"))).toEqual({ month: "2027-01", date: "2027-01-05" });
    expect(nextOccurrence(r(31, "2027-02"))).toEqual({ month: "2027-02", date: "2027-02-28" });
  });

  it("bekleyenler tarihe göre sıralanır; aylık toplam", () => {
    const a = { ...r(10, "2026-12"), id: "a", amount: 100 };
    const b = { ...r(3, "2026-12"), id: "b", amount: 250 };
    expect(allPending([a, b], "2026-12-17").map((p) => p.recurring.id)).toEqual(["b", "a"]);
    expect(monthlyTotal([a, b])).toBe(350);
  });
});
