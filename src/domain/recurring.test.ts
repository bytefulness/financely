import { describe, expect, it } from "vitest";
import { allPending, dueDate, firstMonth, MAX_PENDING, monthStatus, monthlyTotal, nextOccurrence, pendingOccurrences, skippedThisMonth } from "./recurring";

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

  it("eklenirken atlanan bu ay: vadesi geçmiş ve ödeme gelecek aydan başlıyorsa", () => {
    expect(skippedThisMonth("2027-01", 5, "2026-12-17")).toBe(true);
    expect(skippedThisMonth("2027-01", 17, "2026-12-17")).toBe(true);
    expect(skippedThisMonth("2027-01", 20, "2026-12-17")).toBe(false);
    expect(skippedThisMonth("2026-12", 5, "2026-12-17")).toBe(false);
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

describe("bu ayın durumu", () => {
  const T = "2026-12-17";
  const s = (day: number, startMonth: string, lastMonth: string | null, paid: [string, number][] = []) =>
    monthStatus({ id: "r", day, startMonth, lastMonth }, T, new Map(paid));

  it("bu ay eklenmişse ödendi, eklenmeden geçilmişse atlandı", () => {
    expect(s(5, "2026-10", "2026-12", [["r", 85_000]])).toEqual({ kind: "paid", date: "2026-12-05", amount: 85_000 });
    expect(s(5, "2026-10", "2026-12")).toEqual({ kind: "skipped", date: "2026-12-05" });
  });

  it("vadesi gelmiş ama işlenmemiş ay onay bekler; birikenler sayılır", () => {
    expect(s(5, "2026-10", "2026-11")).toEqual({ kind: "pending", date: "2026-12-05", count: 1 });
    expect(s(5, "2026-10", null)).toEqual({ kind: "pending", date: "2026-10-05", count: 3 });
  });

  it("vadesi gelmemişse kalan gün; yeni ödeme gelecek aydan başlıyorsa oraya sayar", () => {
    expect(s(20, "2026-10", "2026-11")).toEqual({ kind: "upcoming", date: "2026-12-20", daysLeft: 3 });
    expect(s(3, "2027-01", null)).toEqual({ kind: "upcoming", date: "2027-01-03", daysLeft: 17 });
  });
});
