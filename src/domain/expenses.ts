import { CALENDAR, periodOf, periodRange, type Cutoff } from "./cycle";
import { addDays, addMonths, daysBetween, monthOf, type Day, type MonthKey } from "./dates";
import { monthShort } from "./format";
import type { Kurus } from "./money";
import type { Category, Expense } from "./schemas";

/**
 * Harcamalar ve bütçe. Hesaptan çekilen para harcama sayılmaz; harcama yalnızca
 * `expenses` tablosundan gelir.
 */

type ExpenseLike = Pick<Expense, "date" | "amount" | "categoryId">;

/** Listede gösterilecek ad: başlık, yoksa kategori adı. */
export function expenseTitle(e: Pick<Expense, "title">, categoryName: string | undefined): string {
  return e.title || categoryName || "Harcama";
}

/**
 * Başlık alanından önceki kayıtlar: düzenli ödemeden gelen harcamada ödeme adı nota
 * yazılırdı. Onu başlığa taşır; elle yazılmış notlara dokunmaz.
 */
export function withRecurringTitle<T extends Pick<Expense, "title" | "note" | "recurringId">>(e: T): T {
  if (!e.recurringId || e.title || !e.note) return e;
  const { note, ...rest } = e;
  return { ...rest, title: note } as T;
}

/**
 * Yeniden eskiye: önce gün, aynı günde kayıt anı (`createdAt`). Kayıt anı olmayan eski
 * satırlar günün sonuna düşer; aralarında kimlik sırası (sabit kalsın diye).
 */
export function newestFirst(a: Pick<Expense, "date" | "createdAt" | "id">, b: Pick<Expense, "date" | "createdAt" | "id">): number {
  if (a.date !== b.date) return a.date < b.date ? 1 : -1;
  const t = (b.createdAt ?? 0) - (a.createdAt ?? 0);
  return t || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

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
/** Grafikteki bir dilim (gün, hafta ya da dönem): [from, to] aralığındaki harcamaların toplamı. */
export type SpendBucket = { index: number; label: string; from: Day; to: Day; total: Kurus; status: WeekStatus };
export type WeekBucket = SpendBucket;

function bucketStatus(from: Day, to: Day, today: Day): WeekStatus {
  return today > to ? "past" : today >= from ? "current" : "future";
}

function sumBetween(expenses: readonly ExpenseLike[], from: Day, to: Day): Kurus {
  let total = 0;
  for (const e of expenses) if (e.date >= from && e.date <= to) total += e.amount;
  return total;
}

/** Dönemin her günü; etiket ayın günü ("14"). */
export function dailyBuckets(expenses: readonly ExpenseLike[], period: MonthKey, today: Day, cutoff: Cutoff = CALENDAR): SpendBucket[] {
  const range = periodRange(period, cutoff);
  const days = daysBetween(range.from, range.to) + 1;
  const totals = new Map<Day, Kurus>();
  for (const e of expenses) if (e.date >= range.from && e.date <= range.to) totals.set(e.date, (totals.get(e.date) ?? 0) + e.amount);
  return Array.from({ length: days }, (_, i) => {
    const day = addDays(range.from, i);
    return { index: i, label: String(Number(day.slice(8))), from: day, to: day, total: totals.get(day) ?? 0, status: bucketStatus(day, day, today) };
  });
}

/** `period` ile biten `count` dönem (kesim gününe uyar); etiket ayın kısa adı. */
export function monthlyBuckets(
  expenses: readonly ExpenseLike[],
  period: MonthKey,
  today: Day,
  cutoff: Cutoff = CALENDAR,
  count = 6,
): SpendBucket[] {
  return Array.from({ length: count }, (_, i) => {
    const m = addMonths(period, i - count + 1);
    const { from, to } = periodRange(m, cutoff);
    return { index: i, label: monthShort(m), from, to, total: sumBetween(expenses, from, to), status: bucketStatus(from, to, today) };
  });
}

/** Dönemin 1–7, 8–14, 15–21 ve 22–son günleri (takvim ayında ayın günleri). Devam eden hafta "current". */
export function weeklyBuckets(expenses: readonly ExpenseLike[], period: MonthKey, today: Day, cutoff: Cutoff = CALENDAR): WeekBucket[] {
  const range = periodRange(period, cutoff);
  const starts = [0, 7, 14, 21].map((n) => addDays(range.from, n));
  return starts.map((from, i) => {
    const to = i < 3 ? addDays(starts[i + 1]!, -1) : range.to;
    return { index: i, label: `${i + 1}. hf`, from, to, total: sumBetween(expenses, from, to), status: bucketStatus(from, to, today) };
  });
}

/** Dönemin tamamı geçti mi? Ay sonu raporu ve "bu ay" dili için. */
export function isMonthClosed(period: MonthKey, today: Day, cutoff: Cutoff = CALENDAR): boolean {
  return today > periodRange(period, cutoff).to;
}

export function isFutureMonth(period: MonthKey, today: Day, cutoff: Cutoff = CALENDAR): boolean {
  return periodRange(period, cutoff).from > today;
}

/**
 * Dönem başından bugüne harcama ile önceki dönemin aynı sayıdaki ilk günlerinin
 * karşılaştırması (önceki dönemin son gününe kırpılır). Dönem ortasında tam dönemle
 * kıyas yanıltıcı olurdu. Takvim ayında "1…bugünün günü" demektir.
 */
export function monthToDate(expenses: readonly ExpenseLike[], today: Day, cutoff: Cutoff = CALENDAR) {
  const month = periodOf(today, cutoff);
  const prev = addMonths(month, -1);
  const cur = periodRange(month, cutoff);
  const before = periodRange(prev, cutoff);
  const elapsed = daysBetween(cur.from, today);
  const shifted = addDays(before.from, elapsed);
  const prevTo = shifted < before.to ? shifted : before.to;
  let current = 0;
  let previous = 0;
  for (const e of expenses) {
    if (e.date >= cur.from && e.date <= today) current += e.amount;
    else if (e.date >= before.from && e.date <= prevTo) previous += e.amount;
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
      days += daysBetween(w.from, w.to) + 1;
    } else if (w.status === "current") {
      spent += w.total;
      days += daysBetween(w.from, today) + 1;
    }
  }
  const daily = current && days > 0 ? spent / days : 0;
  return weeks.map((w) => {
    if (w.status !== "future" || !current) return { ...w, value: w.total, projected: false };
    const len = daysBetween(w.from, w.to) + 1;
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
