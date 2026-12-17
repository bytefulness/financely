import { addDays, monthOf, type Day, type MonthKey } from "./dates";

/** Türkçe ay adları ve ekleri. Ek uyumu kurala değil tabloya bağlı: 12 kelime. */
const MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
const MONTHS_SHORT = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];
/** -dan/-den: "Kasım'dan +%8,5" */
const ABLATIVE = ["tan", "tan", "tan", "dan", "tan", "dan", "dan", "tan", "den", "den", "dan", "tan"];
/** -da/-de: "Eylül'de %41,0" */
const LOCATIVE = ["ta", "ta", "ta", "da", "ta", "da", "da", "ta", "de", "de", "da", "ta"];

const monthIndex = (m: MonthKey) => Number(m.slice(5, 7)) - 1;

export function monthName(m: MonthKey): string {
  return MONTHS[monthIndex(m)]!;
}

export function monthShort(m: MonthKey): string {
  return MONTHS_SHORT[monthIndex(m)]!;
}

/** "Aralık 2026" */
export function monthLabel(m: MonthKey): string {
  return `${monthName(m)} ${m.slice(0, 4)}`;
}

/** "Kasım'dan" */
export function monthFrom(m: MonthKey): string {
  return `${monthName(m)}'${ABLATIVE[monthIndex(m)]}`;
}

/** Kısaltmanın okunuşuna göre: "Eyl'de", "Kas'ta", "Nis'te". */
const LOCATIVE_SHORT = ["da", "da", "da", "te", "da", "da", "de", "da", "de", "de", "ta", "da"];

/** "Eyl'de" */
export function monthShortIn(m: MonthKey): string {
  return `${monthShort(m)}'${LOCATIVE_SHORT[monthIndex(m)]}`;
}

/** "Eylül'de" */
export function monthIn(m: MonthKey): string {
  return `${monthName(m)}'${LOCATIVE[monthIndex(m)]}`;
}

/** "17 Ara"; yıl bugünkünden farklıysa "17 Ara 2025". */
export function shortDate(day: Day, today?: Day): string {
  const d = Number(day.slice(8, 10));
  const base = `${d} ${monthShort(monthOf(day))}`;
  return today && today.slice(0, 4) !== day.slice(0, 4) ? `${base} ${day.slice(0, 4)}` : base;
}

/** "Bugün", "Dün" ya da "17 Ara". */
export function relativeDay(day: Day, today: Day): string {
  if (day === today) return "Bugün";
  if (day === addDays(today, -1)) return "Dün";
  return shortDate(day, today);
}

/** Tarih çipi: "Bugün, 17 Ara", "Dün, 16 Ara" ya da "12 Ara". */
export function dateChipLabel(day: Day, today: Day): string {
  const rel = relativeDay(day, today);
  return rel === "Bugün" || rel === "Dün" ? `${rel}, ${shortDate(day)}` : rel;
}

/** Cihaz saatine göre: 05–12 Günaydın, 12–18 İyi günler, 18–23 İyi akşamlar, 23–05 İyi geceler. */
export function greeting(hour: number): string {
  if (hour >= 5 && hour < 12) return "Günaydın";
  if (hour >= 12 && hour < 18) return "İyi günler";
  if (hour >= 18 && hour < 23) return "İyi akşamlar";
  return "İyi geceler";
}

/** Sayının okunuşuna göre iyelik eki: 1→i, 2→si, 3→ü, … 90→ı, 100→ü. */
const UNIT_SUFFIX = ["ı", "i", "si", "ü", "ü", "i", "sı", "si", "i", "u"];
const TEN_SUFFIX = ["", "u", "si", "u", "ı", "si", "ı", "i", "i", "ı"];

export function possessiveSuffix(n: number): string {
  const v = Math.abs(Math.round(n));
  if (v === 0) return "ı";
  if (v % 10) return UNIT_SUFFIX[v % 10]!;
  const tens = Math.floor(v / 10) % 10;
  if (tens) return TEN_SUFFIX[tens]!;
  if (Math.floor(v / 100) % 10) return "ü";
  return "i";
}

/** Oran → "%90'ı", "%50'si", "%100'ü". */
export function percentWithSuffix(ratio: number): string {
  const n = Math.round(ratio * 100);
  return `%${n}'${possessiveSuffix(n)}`;
}
