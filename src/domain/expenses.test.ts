import { describe, expect, it } from "vitest";
import {
  budgetCrossing,
  budgetRatio,
  categoryTotals,
  changeRatio,
  inMonth,
  isFutureMonth,
  isMonthClosed,
  monthlyBudget,
  monthToDate,
  projectWeeks,
  totalOf,
  weeklyBuckets,
  dailyBuckets,
  monthlyBuckets,
  expenseTitle,
  withRecurringTitle,
  newestFirst,
} from "./expenses";
import { dateChipLabel, greeting, monthFrom, monthIn, monthLabel, monthShortIn, percentWithSuffix, relativeDay, shortDate } from "./format";

const e = (date: string, amount: number, categoryId = "a") => ({ date, amount, categoryId });

describe("harcama toplamları", () => {
  const list = [e("2026-11-30", 500), e("2026-12-01", 100), e("2026-12-17", 250, "b"), e("2026-12-31", 50)];

  it("ay filtresi ve toplam", () => {
    expect(totalOf(inMonth(list, "2026-12"))).toBe(400);
  });

  it("kategori toplamları", () => {
    expect(categoryTotals(inMonth(list, "2026-12"))).toEqual(new Map([["a", 150], ["b", 250]]));
  });
});

describe("bütçe", () => {
  it("bütçesi olan etkin kategorilerin toplamı", () => {
    expect(
      monthlyBudget([
        { monthlyBudget: 1_000, archived: false },
        { monthlyBudget: null, archived: false },
        { monthlyBudget: 500, archived: true },
        { monthlyBudget: 0, archived: false },
      ]),
    ).toBe(1_000);
    expect(monthlyBudget([{ monthlyBudget: null, archived: false }])).toBeNull();
  });

  it("bütçe yüzdesi ve önceki aya göre fark", () => {
    expect(budgetRatio(900, 1_000)).toBe(0.9);
    expect(budgetRatio(900, null)).toBeNull();
    expect(budgetRatio(900, 0)).toBeNull();
    expect(changeRatio(1_085, 1_000)).toBeCloseTo(0.085);
    expect(changeRatio(100, 0)).toBeNull();
  });
});

describe("haftalık", () => {
  it("1–7, 8–14, 15–21, 22–son; devam eden hafta işaretli", () => {
    const w = weeklyBuckets([e("2026-12-07", 1), e("2026-12-08", 2), e("2026-12-17", 3), e("2026-12-31", 4)], "2026-12", "2026-12-17");
    expect(w.map((b) => [b.from, b.to, b.total, b.status])).toEqual([
      ["2026-12-01", "2026-12-07", 1, "past"],
      ["2026-12-08", "2026-12-14", 2, "past"],
      ["2026-12-15", "2026-12-21", 3, "current"],
      ["2026-12-22", "2026-12-31", 4, "future"],
    ]);
  });

  it("günlük: dönemin her günü, bugün işaretli", () => {
    const d = dailyBuckets([e("2026-12-01", 5), e("2026-12-01", 7), e("2026-12-17", 3), e("2026-11-30", 99)], "2026-12", "2026-12-17");
    expect(d).toHaveLength(31);
    expect(d[0]).toMatchObject({ label: "1", from: "2026-12-01", total: 12, status: "past" });
    expect(d[16]).toMatchObject({ label: "17", total: 3, status: "current" });
    expect(d[17]).toMatchObject({ status: "future", total: 0 });
  });

  it("günlük: kesim gününe uyar (15 Kas–14 Ara)", () => {
    const d = dailyBuckets([e("2026-11-15", 1)], "2026-12", "2026-12-17", 14);
    expect(d).toHaveLength(30);
    expect(d[0]).toMatchObject({ from: "2026-11-15", label: "15", total: 1 });
    expect(d.at(-1)).toMatchObject({ from: "2026-12-14", status: "past" });
  });

  it("aylık: seçilen dönemle biten 6 dönem", () => {
    const m = monthlyBuckets([e("2026-07-31", 1), e("2026-12-02", 2), e("2026-12-20", 3), e("2026-06-30", 9)], "2026-12", "2026-12-17");
    expect(m.map((b) => [b.label, b.total, b.status])).toEqual([
      ["Tem", 1, "past"],
      ["Ağu", 0, "past"],
      ["Eyl", 0, "past"],
      ["Eki", 0, "past"],
      ["Kas", 0, "past"],
      ["Ara", 5, "current"],
    ]);
    expect(monthlyBuckets([], "2026-12", "2026-12-17", 14).at(-1)).toMatchObject({ from: "2026-11-15", to: "2026-12-14", status: "past" });
  });

  it("şubatta son hafta 22–28", () => {
    expect(weeklyBuckets([], "2026-02", "2026-12-17").at(-1)).toMatchObject({ to: "2026-02-28", status: "past" });
  });

  it("ay kapandı mı", () => {
    expect(isMonthClosed("2026-11", "2026-12-01")).toBe(true);
    expect(isMonthClosed("2026-12", "2026-12-31")).toBe(false);
  });
});

describe("biçim", () => {
  it("ay adları ve ekler", () => {
    expect(monthLabel("2026-12")).toBe("Aralık 2026");
    expect(monthFrom("2026-11")).toBe("Kasım'dan");
    expect(monthFrom("2026-12")).toBe("Aralık'tan");
    expect(monthFrom("2026-09")).toBe("Eylül'den");
    expect(monthIn("2026-09")).toBe("Eylül'de");
    expect(monthIn("2026-04")).toBe("Nisan'da");
    expect(monthShortIn("2026-09")).toBe("Eyl'de");
    expect(monthShortIn("2026-11")).toBe("Kas'ta");
    expect(monthShortIn("2026-04")).toBe("Nis'te");
    expect(monthShortIn("2026-05")).toBe("May'da");
  });

  it("göreli gün", () => {
    expect(relativeDay("2026-12-17", "2026-12-17")).toBe("Bugün");
    expect(relativeDay("2026-12-16", "2026-12-17")).toBe("Dün");
    expect(relativeDay("2026-12-31", "2027-01-01")).toBe("Dün");
    expect(relativeDay("2026-12-03", "2026-12-17")).toBe("3 Ara");
    expect(shortDate("2025-12-03", "2026-12-17")).toBe("3 Ara 2025");
    expect(dateChipLabel("2026-12-17", "2026-12-17")).toBe("Bugün, 17 Ara");
  });

  it("selamlama sınırları", () => {
    expect([4, 5, 11, 12, 17, 18, 22, 23, 0].map(greeting)).toEqual([
      "İyi geceler",
      "Günaydın",
      "Günaydın",
      "İyi günler",
      "İyi günler",
      "İyi akşamlar",
      "İyi akşamlar",
      "İyi geceler",
      "İyi geceler",
    ]);
  });

  it("yüzde iyelik eki", () => {
    expect([0.9, 0.5, 1, 0.33, 0.06, 0.4, 1.2, 0.01, 0.09, 0].map(percentWithSuffix)).toEqual([
      "%90'ı",
      "%50'si",
      "%100'ü",
      "%33'ü",
      "%6'sı",
      "%40'ı",
      "%120'si",
      "%1'i",
      "%9'u",
      "%0'ı",
    ]);
  });
});

describe("ay başından bugüne", () => {
  const e = (date: string, amount: number) => ({ date, amount, categoryId: "x" });
  it("önceki ayın aynı günleriyle kıyaslar", () => {
    const r = monthToDate([e("2026-11-03", 100), e("2026-11-17", 50), e("2026-11-18", 999), e("2026-12-01", 120), e("2026-12-17", 60), e("2026-12-18", 5)], "2026-12-17");
    expect(r).toMatchObject({ month: "2026-12", prev: "2026-11", current: 180, previous: 150 });
    expect(r.change).toBeCloseTo(0.2, 10);
  });
  it("kısa önceki ayda son güne kırpar (31 Mart → 28 Şubat)", () => {
    const r = monthToDate([e("2027-02-28", 10), e("2027-03-31", 20)], "2027-03-31");
    expect(r).toMatchObject({ current: 20, previous: 10 });
  });
  it("önceki ay boşsa oran yok", () => {
    expect(monthToDate([e("2026-12-01", 1)], "2026-12-17").change).toBeNull();
  });
});

describe("haftalık tahmin", () => {
  const e = (date: string, amount: number) => ({ date, amount, categoryId: "x" });
  it("gelecek haftalar = ay başından bugüne günlük ortalama × gün sayısı", () => {
    // 17 Aralık: 1–7 geçti, 8–14 geçti, 15–21 sürüyor (3 gün), 22–31 gelecek (10 gün). 17 günde 1.700 → günde 100.
    const weeks = weeklyBuckets([e("2026-12-02", 700), e("2026-12-09", 700), e("2026-12-16", 300)], "2026-12", "2026-12-17");
    const p = projectWeeks(weeks, "2026-12-17");
    expect(p.map((w) => [w.value, w.projected])).toEqual([
      [700, false],
      [700, false],
      [300, false],
      [1000, true],
    ]);
  });
  it("geçmiş ayda tahmin yok", () => {
    const weeks = weeklyBuckets([e("2026-11-02", 500)], "2026-11", "2026-12-17");
    expect(projectWeeks(weeks, "2026-12-17").every((w) => !w.projected)).toBe(true);
  });
});

describe("bütçe eşiği", () => {
  const B = 100_000;
  it("%100'ü geçen harcama 'over'", () => {
    expect(budgetCrossing(95_000, 101_000, B)).toBe("over");
    expect(budgetCrossing(100_000, 100_001, B)).toBe("over");
  });
  it("%90'a ulaşan harcama 'near'", () => {
    expect(budgetCrossing(85_000, 90_000, B)).toBe("near");
    expect(budgetCrossing(80_000, 99_000, B)).toBe("near");
  });
  it("eşik geçilmediyse ya da zaten geçilmişse sessiz", () => {
    expect(budgetCrossing(10_000, 20_000, B)).toBeNull();
    expect(budgetCrossing(91_000, 95_000, B)).toBeNull();
    expect(budgetCrossing(120_000, 130_000, B)).toBeNull();
    expect(budgetCrossing(95_000, 90_000, B)).toBeNull();
    expect(budgetCrossing(0, 500_000, null)).toBeNull();
  });
});

describe("kesim dönemiyle", () => {
  const e = (date: string, amount: number) => ({ date, amount, categoryId: "x" });
  it("haftalar dönem başından sayılır (kesim 14 → Ocak dönemi 15 Ara – 14 Oca)", () => {
    const w = weeklyBuckets([e("2026-12-15", 1), e("2026-12-22", 2), e("2027-01-14", 3), e("2027-01-15", 99)], "2027-01", "2026-12-23", 14);
    expect(w.map((x) => [x.from, x.to, x.total, x.status])).toEqual([
      ["2026-12-15", "2026-12-21", 1, "past"],
      ["2026-12-22", "2026-12-28", 2, "current"],
      ["2026-12-29", "2027-01-04", 0, "future"],
      ["2027-01-05", "2027-01-14", 3, "future"],
    ]);
  });
  it("dönem başından bugüne, önceki dönemin aynı günleriyle", () => {
    // Bugün 17 Ara, kesim 14: dönem Ocak (15 Ara–), 3. gün. Önceki dönem Aralık (15 Kas–), 15–17 Kas.
    const r = monthToDate([e("2026-11-15", 10), e("2026-11-17", 20), e("2026-11-18", 999), e("2026-12-14", 999), e("2026-12-15", 30)], "2026-12-17", 14);
    expect(r).toMatchObject({ month: "2027-01", prev: "2026-12", current: 30, previous: 30 });
  });
  it("dönem gelecekte mi / kapandı mı", () => {
    expect(isMonthClosed("2026-12", "2026-12-15", 14)).toBe(true);
    expect(isFutureMonth("2027-01", "2026-12-17", 14)).toBe(false);
    expect(isFutureMonth("2027-02", "2026-12-17", 14)).toBe(true);
  });
});

describe("başlık", () => {
  it("başlık yoksa kategori adı, o da yoksa 'Harcama'", () => {
    expect(expenseTitle({ title: "Migros" }, "Market")).toBe("Migros");
    expect(expenseTitle({}, "Market")).toBe("Market");
    expect(expenseTitle({}, undefined)).toBe("Harcama");
  });

  it("eski kayıt: düzenli ödemenin notu başlığa taşınır, elle yazılmış not kalır", () => {
    expect(withRecurringTitle({ recurringId: "r", note: "Kira" })).toEqual({ recurringId: "r", title: "Kira" });
    const manual = { note: "Çay" };
    expect(withRecurringTitle(manual)).toBe(manual);
    const done = { recurringId: "r", title: "Kira", note: "Ocak" };
    expect(withRecurringTitle(done)).toBe(done);
  });
});

describe("yeniden eskiye sıra", () => {
  it("önce gün, aynı günde son girilen üstte; kayıt anı olmayan eski satırlar günün sonunda", () => {
    const rows = [
      { id: "a", date: "2026-12-27", createdAt: 5 },
      { id: "b", date: "2026-12-28", createdAt: 100 },
      { id: "c", date: "2026-12-28" },
      { id: "d", date: "2026-12-28", createdAt: 300 },
      { id: "e", date: "2026-12-28", createdAt: 200 },
    ];
    expect([...rows].sort(newestFirst).map((r) => r.id)).toEqual(["d", "e", "b", "c", "a"]);
  });
});
