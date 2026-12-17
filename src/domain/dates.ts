/**
 * `YYYY-MM-DD` gün ve `YYYY-MM` ay anahtarlarıyla çalışan küçük yardımcılar.
 * Saat dilimi kayması olmasın diye bütün hesap UTC gece yarısı üzerinden yapılır;
 * gün bir takvim günüdür, an değil.
 */

export type Day = string; // YYYY-MM-DD
export type MonthKey = string; // YYYY-MM

const MS_PER_DAY = 86_400_000;
const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_RE = /^(\d{4})-(\d{2})$/;

const pad = (n: number, w = 2) => String(n).padStart(w, "0");

/** Gün → 1970-01-01'den beri gün sayısı. Geçersiz tarihte hata fırlatır. */
export function toEpochDay(day: Day): number {
  const m = DAY_RE.exec(day);
  if (!m) throw new Error(`Geçersiz gün: ${day}`);
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const ms = Date.UTC(y, mo - 1, d);
  const back = new Date(ms);
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) {
    throw new Error(`Geçersiz gün: ${day}`);
  }
  return ms / MS_PER_DAY;
}

export function fromEpochDay(n: number): Day {
  const d = new Date(n * MS_PER_DAY);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function isValidDay(value: string): boolean {
  try {
    toEpochDay(value);
    return true;
  } catch {
    return false;
  }
}

export function isMonthKey(value: string): boolean {
  const m = MONTH_RE.exec(value);
  if (!m) return false;
  const mo = Number(m[2]);
  return mo >= 1 && mo <= 12;
}

/** b − a, gün olarak. */
export function daysBetween(a: Day, b: Day): number {
  return toEpochDay(b) - toEpochDay(a);
}

export function addDays(day: Day, n: number): Day {
  return fromEpochDay(toEpochDay(day) + n);
}

export function monthOf(day: Day): MonthKey {
  return day.slice(0, 7);
}

export function firstDayOfMonth(month: MonthKey): Day {
  return `${month}-01`;
}

export function daysInMonth(month: MonthKey): number {
  const [y, mo] = month.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(y, mo, 0)).getUTCDate();
}

export function lastDayOfMonth(month: MonthKey): Day {
  return `${month}-${pad(daysInMonth(month))}`;
}

export function addMonths(month: MonthKey, n: number): MonthKey {
  const [y, mo] = month.split("-").map(Number) as [number, number];
  const idx = y * 12 + (mo - 1) + n;
  return `${pad(Math.floor(idx / 12), 4)}-${pad((idx % 12) + 1)}`;
}

/** Cihazın yerel saatine göre bugünün günü. Domain dışında (UI'da) çağrılır. */
export function localToday(now: Date = new Date()): Day {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function compareDays(a: Day, b: Day): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
