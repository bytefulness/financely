import { CALENDAR, periodOf, periodRange, type Cutoff } from "./cycle";
import { addMonths, daysInMonth, monthOf, type Day, type MonthKey } from "./dates";
import { monthIn, monthLabel, monthName } from "./format";
import type { Kurus } from "./money";

/** Hızlı ekle'de sunulan taksit sayıları (1 = tek çekim). */
export const INSTALLMENT_OPTIONS = [1, 2, 3, 4, 6, 9, 12] as const;
export const MAX_INSTALLMENTS = 36;

/**
 * Toplamı eşit taksitlere böler. Bölünmeyen kuruşlar ilk taksite eklenir
 * (bankaların yaptığı gibi); parçaların toplamı her zaman toplama eşittir.
 */
export function splitInstallments(total: Kurus, count: number): Kurus[] {
  if (!Number.isInteger(total) || total <= 0) throw new Error("Toplam pozitif kuruş olmalı");
  if (!Number.isInteger(count) || count < 1 || count > MAX_INSTALLMENTS) throw new Error("Geçersiz taksit sayısı");
  const base = Math.floor(total / count);
  if (base <= 0) throw new Error("Taksit tutarı sıfır olamaz");
  return Array.from({ length: count }, (_, i) => (i === 0 ? total - base * (count - 1) : base));
}

/**
 * Taksitlerin tarihleri: ilki alışveriş günü, sonrakiler izleyen aylarda aynı gün
 * (17 Ara → 17 Oca → 17 Şub; kısa ayda ayın son günü). i. taksit her zaman ilk taksitin
 * döneminden i sonraki harcama dönemine düşer: gün o dönemin dışında kalırsa (ay sonu
 * alışverişi, kesim günü yakını) dönemin sınırına çekilir. Gelecek tarihli taksit, günü
 * gelene kadar harcama sayılmaz; o zamana kadar "ödenecek" tarafında görünür.
 */
export function installmentDates(first: Day, count: number, cutoff: Cutoff = CALENDAR): Day[] {
  const p = periodOf(first, cutoff);
  const day = Number(first.slice(8, 10));
  return Array.from({ length: count }, (_, i) => {
    if (i === 0) return first;
    const m = addMonths(monthOf(first), i);
    const candidate = `${m}-${String(Math.min(day, daysInMonth(m))).padStart(2, "0")}`;
    const { from, to } = periodRange(addMonths(p, i), cutoff);
    return candidate < from ? from : candidate > to ? to : candidate;
  });
}

/** "Taksit 2/6" */
export function installmentLabel(i: { index: number; count: number }): string {
  return `Taksit ${i.index}/${i.count}`;
}

/** Planın ekstre dönemleri: ilk taksitin dönemi ve son taksitin dönemi. */
export function installmentSpan(first: Day, count: number, cutoff: Cutoff = CALENDAR): { from: MonthKey; to: MonthKey } {
  const from = periodOf(first, cutoff);
  return { from, to: addMonths(from, count - 1) };
}

/** Bir yıldan uzak dönem yılıyla yazılır; yakın olanlarda ay adı yeter ("Şubat" yarın da bu Şubat'tır). */
const far = (m: MonthKey, today: Day, cutoff: Cutoff) => m > addMonths(periodOf(today, cutoff), 11);
const shortMonth = (m: MonthKey, today: Day, cutoff: Cutoff) => (far(m, today, cutoff) ? monthLabel(m) : monthName(m));

/** "Aralık → Şubat"; bir yıldan uzak bitişte yılıyla: "Aralık → Mart 2028". */
export function installmentSpanLabel(first: Day, count: number, today: Day, cutoff: Cutoff = CALENDAR): string {
  const { from, to } = installmentSpan(first, count, cutoff);
  return `${shortMonth(from, today, cutoff)} → ${shortMonth(to, today, cutoff)}`;
}

export type PlanProgress = { paid: number; count: number; remaining: Kurus; done: boolean; endLabel: string };

/**
 * Kayıtlı planın durumu: günü gelmiş taksit sayısı, kalan tutar ve bitiş. `endLabel`
 * "Şubat'ta biter" / "Şubat'ta bitti"; bir yıldan uzaksa "son taksit Mart 2028".
 */
export function planProgress(rows: readonly { date: Day; amount: Kurus }[], today: Day, cutoff: Cutoff = CALENDAR): PlanProgress {
  const paid = rows.filter((r) => r.date <= today).length;
  const remaining = rows.filter((r) => r.date > today).reduce((s, r) => s + r.amount, 0);
  const done = paid === rows.length;
  const last = rows.reduce((m, r) => (r.date > m ? r.date : m), rows[0]?.date ?? today);
  const end = periodOf(last, cutoff);
  const endLabel = far(end, today, cutoff) ? `son taksit ${monthLabel(end)}` : `${monthIn(end)} ${done ? "bitti" : "biter"}`;
  return { paid, count: rows.length, remaining, done, endLabel };
}
