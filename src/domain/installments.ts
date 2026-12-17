import { CALENDAR, periodOf, periodRange, type Cutoff } from "./cycle";
import { addMonths, type Day } from "./dates";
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
 * Taksitlerin tarihleri: ilki alışveriş günü, sonrakiler izleyen harcama dönemlerinin
 * ilk günü (takvim ayında ayın 1'i, kesim 14'te ayın 15'i). Böylece bir taksit, ait
 * olduğu dönemin içinde hiçbir zaman "ileri tarihli" kalmaz.
 */
export function installmentDates(first: Day, count: number, cutoff: Cutoff = CALENDAR): Day[] {
  const p = periodOf(first, cutoff);
  return Array.from({ length: count }, (_, i) => (i === 0 ? first : periodRange(addMonths(p, i), cutoff).from));
}

/** "Taksit 2/6" */
export function installmentLabel(i: { index: number; count: number }): string {
  return `Taksit ${i.index}/${i.count}`;
}
