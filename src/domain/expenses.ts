import { addMonths, daysInMonth, firstDayOfMonth, lastDayOfMonth, monthOf, type Day, type MonthKey } from "./dates";
import type { Kurus } from "./money";
import type { Category, Expense } from "./schemas";

/**
 * Harcamalar ve bütçe. Hesaptan çekilen para harcama sayılmaz; harcama yalnızca
 * `expenses` tablosundan gelir.
 */

type ExpenseLike = Pick<Expense, "date" | "amount" | "categoryId">;

export function inMonth<T extends ExpenseLike>(expenses: readonly T[], month: MonthKey): T[] {
  return expenses.filter((e) => monthOf(e.date) === month);
}

export function totalOf(expenses: readonly ExpenseLike[]): Kurus {
  let t = 0;
  for (const e of expenses) t += e.amount;
  return t;
}

export function categoryTotals(expenses: readonly ExpenseLike[]): Map<string, Kurus> {
  const map = new Map<string, Kurus>();
  for (const e of expenses) map.set(e.categoryId, (map.get(e.categoryId) ?? 0) + e.amount);
  return map;
}

/** Aylık bütçe = bütçesi olan etkin kategorilerin bütçeleri toplamı. Hiçbirinde yoksa null. */
export function monthlyBudget(categories: readonly Pick<Category, "monthlyBudget" | "archived">[]): Kurus | null {
  let total = 0;
  let any = false;
  for (const c of categories) {
    if (c.archived || c.monthlyBudget === null) continue;
    total += c.monthlyBudget;
    any = true;
  }
  return any ? total : null;
}

/** Bütçe yüzdesi = ayın harcaması ÷ bütçe. Bütçe yoksa ya da 0 ise null. */
export function budgetRatio(spent: Kurus, budget: Kurus | null): number | null {
  return budget ? spent / budget : null;
}

/** Önceki aya göre oran farkı (0,085 = %8,5 fazla). Önceki ay 0 ise null. */
export function changeRatio(current: Kurus, previous: Kurus): number | null {
  return previous > 0 ? current / previous - 1 : null;
}

export type WeekStatus = "past" | "current" | "future";
export type WeekBucket = { index: number; label: string; from: Day; to: Day; total: Kurus; status: WeekStatus };

/** Ayın 1–7, 8–14, 15–21, 22–son günleri. Devam eden hafta "current". */
export function weeklyBuckets(expenses: readonly ExpenseLike[], month: MonthKey, today: Day): WeekBucket[] {
  const last = daysInMonth(month);
  const ranges: [number, number][] = [
    [1, 7],
    [8, 14],
    [15, 21],
    [22, last],
  ];
  const day = (n: number) => `${month}-${String(n).padStart(2, "0")}`;
  return ranges.map(([a, b], i) => {
    const from = day(a);
    const to = day(b);
    const status: WeekStatus = today > to ? "past" : today >= from ? "current" : "future";
    let total = 0;
    for (const e of expenses) if (e.date >= from && e.date <= to) total += e.amount;
    return { index: i, label: `${i + 1}. hf`, from, to, total, status };
  });
}

/** Ayın tamamı geçti mi? Ay sonu raporu ve "bu ay" dili için. */
export function isMonthClosed(month: MonthKey, today: Day): boolean {
  return today > lastDayOfMonth(month);
}

export function isFutureMonth(month: MonthKey, today: Day): boolean {
  return firstDayOfMonth(month) > today;
}

/**
 * Ay başından bugüne harcama ile önceki ayın aynı günlerinin (1…bugünün günü, o ayın
 * son gününe kırpılır) karşılaştırması. Ay ortasında tam ayla kıyas yanıltıcı olurdu.
 */
export function monthToDate(expenses: readonly ExpenseLike[], today: Day) {
  const month = monthOf(today);
  const prev = addMonths(month, -1);
  const dayNo = Math.min(Number(today.slice(8, 10)), daysInMonth(prev));
  const prevTo = `${prev}-${String(dayNo).padStart(2, "0")}`;
  let current = 0;
  let previous = 0;
  for (const e of expenses) {
    if (e.date >= firstDayOfMonth(month) && e.date <= today) current += e.amount;
    else if (e.date >= firstDayOfMonth(prev) && e.date <= prevTo) previous += e.amount;
  }
  return { month, prev, current, previous, change: changeRatio(current, previous) };
}

/**
 * Haftalık grafikte gelecek haftaların tahmini: ay başından bugüne günlük ortalama ×
 * haftanın gün sayısı. Biten ve devam eden haftalar olduğu gibi kalır (projected: false).
 */
export function projectWeeks(weeks: readonly WeekBucket[], today: Day): (WeekBucket & { value: Kurus; projected: boolean })[] {
  const current = weeks.find((w) => w.status === "current");
  let spent = 0;
  let days = 0;
  for (const w of weeks) {
    if (w.status === "past") {
      spent += w.total;
      days += Number(w.to.slice(8)) - Number(w.from.slice(8)) + 1;
    } else if (w.status === "current") {
      spent += w.total;
      days += Number(today.slice(8)) - Number(w.from.slice(8)) + 1;
    }
  }
  const daily = current && days > 0 ? spent / days : 0;
  return weeks.map((w) => {
    if (w.status !== "future" || !current) return { ...w, value: w.total, projected: false };
    const len = Number(w.to.slice(8)) - Number(w.from.slice(8)) + 1;
    return { ...w, value: Math.round(daily * len), projected: true };
  });
}

/**
 * Bir harcama, ayın toplamını bütçe eşiğinin üstüne taşıdı mı? Yalnızca eşiği
 * geçen kayıtta haber verilir; zaten aşılmış bütçe her harcamada tekrar uyarmaz.
 * "over": %100'ü geçti, "near": %90'a ulaştı.
 */
export function budgetCrossing(before: Kurus, after: Kurus, budget: Kurus | null): "over" | "near" | null {
  if (!budget || budget <= 0 || after <= before) return null;
  if (before <= budget && after > budget) return "over";
  const near = budget * 0.9;
  if (before < near && after >= near && after <= budget) return "near";
  return null;
}
