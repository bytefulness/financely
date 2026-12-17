import { addMonths, daysInMonth, monthOf, type Day, type MonthKey } from "./dates";
import type { Kurus } from "./money";
import type { Recurring } from "./schemas";

/**
 * Düzenli ödemelerin takvimi. Saklanan tek durum `lastMonth` (en son eklenen ya da
 * atlanan ay); bekleyenler ve sıradaki tarih her okumada bundan hesaplanır.
 */

/** Bir yığında en fazla bu kadar geçmiş ay beklemeye alınır (uzun aradan sonra açılışta taşmasın). */
export const MAX_PENDING = 12;

export type Occurrence = { month: MonthKey; date: Day };

/** Ayın `day`. günü; ay kısaysa son günü (31 → Şubat'ta 28/29). */
export function dueDate(month: MonthKey, day: number): Day {
  const d = Math.min(day, daysInMonth(month));
  return `${month}-${String(d).padStart(2, "0")}`;
}

/** Sıradaki (henüz eklenmemiş, atlanmamış) ay. */
export function nextMonth(r: Pick<Recurring, "startMonth" | "lastMonth">): MonthKey {
  return r.lastMonth && r.lastMonth >= r.startMonth ? addMonths(r.lastMonth, 1) : r.startMonth;
}

/** Sıradaki ödeme, vadesi gelmiş olsun olmasın. */
export function nextOccurrence(r: Pick<Recurring, "startMonth" | "lastMonth" | "day">): Occurrence {
  const month = nextMonth(r);
  return { month, date: dueDate(month, r.day) };
}

/** Vadesi bugün ya da önce gelmiş, sırayla bekleyen aylar (eskiden yeniye). */
export function pendingOccurrences(r: Pick<Recurring, "startMonth" | "lastMonth" | "day">, today: Day): Occurrence[] {
  const out: Occurrence[] = [];
  let month = nextMonth(r);
  while (out.length < MAX_PENDING) {
    const date = dueDate(month, r.day);
    if (date > today) break;
    out.push({ month, date });
    month = addMonths(month, 1);
  }
  return out;
}

/**
 * Yeni ödemenin ilk ayı: bu ayın vadesi bugün ya da sonraysa bu ay, geçtiyse gelecek ay
 * (geçmiş ödeme muhtemelen elle girilmiştir, iki kez sayılmasın).
 */
export function firstMonth(day: number, today: Day): MonthKey {
  const month = monthOf(today);
  return dueDate(month, day) >= today ? month : addMonths(month, 1);
}

/** Bir ayda düzenli ödemelerin toplamı. */
export function monthlyTotal(list: readonly Pick<Recurring, "amount">[]): Kurus {
  return list.reduce((s, r) => s + r.amount, 0);
}

/** Bekleyenleri tarihe göre düzleştirir: ana ekrandaki liste. */
export function allPending<R extends Pick<Recurring, "startMonth" | "lastMonth" | "day">>(
  list: readonly R[],
  today: Day,
): (Occurrence & { recurring: R })[] {
  return list
    .flatMap((r) => pendingOccurrences(r, today).map((o) => ({ ...o, recurring: r })))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}
