import { CALENDAR, periodOf, periodRange, type Cutoff } from "./cycle";
import { addMonths, daysInMonth, monthOf, type Day } from "./dates";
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
