import { describe, expect, it } from "vitest";
import { allowanceBasis, dailyAllowance } from "./allowance";
import { reminders } from "./reminders";

const TL = (n: number) => Math.round(n * 100);
const e = (date: string, amount: number) => ({ date, amount: TL(amount) });

describe("harcama payı dayanağı", () => {
  it("bütçe varsa bütçe", () => {
    expect(allowanceBasis(TL(20_000), [e("2026-11-03", 999)], "2026-12-17")).toEqual({ kind: "budget", amount: TL(20_000) });
  });

  it("bütçe yoksa harcama olan son 3 kapanmış dönemin ortalaması; bu dönem ve boş dönemler sayılmaz", () => {
    const history = [e("2026-11-03", 10_000), e("2026-11-20", 2_000), e("2026-09-30", 9_000), e("2026-12-01", 50_000), e("2026-08-31", 70_000)];
    expect(allowanceBasis(null, history, "2026-12-17")).toEqual({ kind: "average", amount: TL(10_500), periods: 2 });
  });

  it("kesim gününe uyar", () => {
    // 14'ünde kesim: "Aralık" dönemi 15 Kas–14 Ara; bugün 17 Ara → kapanmış dönemlerden ilki Aralık.
    expect(allowanceBasis(null, [e("2026-12-10", 6_000), e("2026-11-14", 3_000)], "2026-12-17", 14)).toEqual({
      kind: "average",
      amount: TL(4_500),
      periods: 2,
    });
  });

  it("geçmiş yoksa null", () => {
    expect(allowanceBasis(null, [], "2026-12-17")).toBeNull();
  });
});

describe("günlük harcama payı", () => {
  const basis = { kind: "budget" as const, amount: TL(31_000) };

  it("kalan pay ÷ bugün dahil kalan gün; bugünkü harcama günlük paydan düşer", () => {
    // 1–16 Ara 10.000, bugün 300, ileri tarihli (upcoming içinde sayılan) 5.000 atlanır; bilinen ödemeler 6.000.
    const a = dailyAllowance(basis, [e("2026-12-02", 10_000), e("2026-12-17", 300), e("2026-12-25", 5_000)], { total: TL(6_000) }, "2026-12-17");
    expect(a).toMatchObject({ spentBefore: TL(10_000), todaySpent: TL(300), committed: TL(6_000), daysLeft: 15, remaining: TL(15_000) });
    expect(a.perDay).toBe(TL(1_000));
    expect(a.leftToday).toBe(TL(700));
  });

  it("günlük pay tam liraya aşağı yuvarlanır", () => {
    expect(dailyAllowance({ kind: "budget", amount: TL(1_000) }, [], undefined, "2026-12-29").perDay).toBe(TL(333));
  });

  it("pay bittiyse günlük 0, kalan eksi", () => {
    const a = dailyAllowance(basis, [e("2026-12-05", 30_000), e("2026-12-17", 200)], { total: TL(2_000) }, "2026-12-17");
    expect(a.remaining).toBe(TL(-1_000));
    expect(a.perDay).toBe(0);
    expect(a.leftToday).toBe(TL(-200));
  });

  it("kesim döneminin son günü", () => {
    expect(dailyAllowance(basis, [e("2026-11-15", 1_000)], undefined, "2026-12-14", 14)).toMatchObject({ daysLeft: 1, spentBefore: TL(1_000) });
  });
});

describe("hatırlatmalar", () => {
  const base = { today: "2026-12-17", hasAccountActivity: true, lastSnapshot: "2026-11-30", goldGrams: 0, lastGoldPrice: null };

  it("geçen ayın sonu bir bakiye girişiyle kapsanıyorsa bakiye istenmez", () => {
    expect(reminders(base)).toEqual([]);
    expect(reminders({ ...base, lastSnapshot: "2026-12-02" })).toEqual([]);
  });

  it("geçen ay sonundan önceki son giriş ya da hiç giriş yoksa bakiye istenir", () => {
    expect(reminders({ ...base, lastSnapshot: "2026-11-20" })).toEqual([{ kind: "balance", lastDate: "2026-11-20", days: 27 }]);
    expect(reminders({ ...base, lastSnapshot: null })).toEqual([{ kind: "balance", lastDate: null, days: null }]);
    expect(reminders({ ...base, lastSnapshot: null, hasAccountActivity: false })).toEqual([]);
  });

  it("altın varken fiyat 14 günden eskiyse ya da hiç yoksa fiyat istenir", () => {
    expect(reminders({ ...base, goldGrams: 10, lastGoldPrice: "2026-12-04" })).toEqual([]);
    expect(reminders({ ...base, goldGrams: 10, lastGoldPrice: "2026-12-03" })).toEqual([{ kind: "goldPrice", lastDate: "2026-12-03", days: 14 }]);
    expect(reminders({ ...base, goldGrams: 10 })).toEqual([{ kind: "goldPrice", lastDate: null, days: null }]);
    expect(reminders({ ...base, goldGrams: 0, lastGoldPrice: "2026-01-01" })).toEqual([]);
  });
});
