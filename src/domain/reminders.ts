import { addMonths, daysBetween, lastDayOfMonth, monthOf, type Day } from "./dates";

/**
 * Ana ekrandaki hatırlatmalar. Kâr payı oranı iki bakiye girişi arasındaki büyümeden, aylık kâr payı
 * ay sonu bakiyesinden hesaplanır: geçen ayın sonu bir girişle kapsanmıyorsa bakiye istenir. Altın
 * değeri son girilen fiyattan hesaplanır: altın varken fiyat iki haftadan eskiyse fiyat istenir.
 */

export const GOLD_PRICE_STALE_DAYS = 14;

export type Reminder =
  | { kind: "balance"; lastDate: Day | null; days: number | null }
  | { kind: "goldPrice"; lastDate: Day | null; days: number | null };

export function reminders(input: {
  today: Day;
  /** Hesapta bugüne kadar hareket ya da bakiye girişi var mı (hiç yoksa ilk açılış kartı yeter). */
  hasAccountActivity: boolean;
  lastSnapshot: Day | null;
  goldGrams: number;
  lastGoldPrice: Day | null;
}): Reminder[] {
  const { today } = input;
  const out: Reminder[] = [];
  const since = (d: Day | null) => (d ? daysBetween(d, today) : null);

  const prevMonthEnd = lastDayOfMonth(addMonths(monthOf(today), -1));
  if (input.hasAccountActivity && (input.lastSnapshot === null || input.lastSnapshot < prevMonthEnd)) {
    out.push({ kind: "balance", lastDate: input.lastSnapshot, days: since(input.lastSnapshot) });
  }

  const goldDays = since(input.lastGoldPrice);
  if (input.goldGrams > 0 && (goldDays === null || goldDays >= GOLD_PRICE_STALE_DAYS)) {
    out.push({ kind: "goldPrice", lastDate: input.lastGoldPrice, days: goldDays });
  }
  return out;
}
