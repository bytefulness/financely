import { addDays, monthOf, type Day, type MonthKey } from "./dates";
import type { Kurus } from "./money";
import { paymentOf, type Payment } from "./cash";
import type { Expense } from "./schemas";

/**
 * Harcama arama ve filtre. Metin notta ve kategori adında aranır; Türkçe harfler ve
 * büyük/küçük harf fark etmez ("cay" → "Çay", "IŞIK" → "ışık"). Birden fazla kelime
 * yazılırsa hepsi geçmeli.
 */

export const DATE_PRESETS = ["all", "30d", "3m", "year"] as const;
export type DatePreset = (typeof DATE_PRESETS)[number];

export type ExpenseFilter = {
  text: string;
  categoryIds: readonly string[];
  /** Kuruş; dahil. */
  min: Kurus | null;
  max: Kurus | null;
  date: DatePreset;
  /** Yalnızca kart ya da yalnızca nakit; null ise hepsi. */
  payment: Payment | null;
};

export const EMPTY_FILTER: ExpenseFilter = { text: "", categoryIds: [], min: null, max: null, date: "all", payment: null };

/** Karşılaştırma için sadeleştirir: küçük harf, Türkçe harfler ASCII karşılığına. */
export function fold(s: string): string {
  return s
    .toLocaleLowerCase("tr")
    .replace(/ı/g, "i")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

export function tokens(text: string): string[] {
  return fold(text).split(/\s+/).filter(Boolean);
}

/** Tarih ön ayarının aralığı (bugün dahil); "all" için sınır yok. */
export function presetRange(preset: DatePreset, today: Day): { from: Day | null; to: Day } {
  switch (preset) {
    case "30d":
      return { from: addDays(today, -29), to: today };
    case "3m":
      return { from: addDays(today, -89), to: today };
    case "year":
      return { from: `${today.slice(0, 4)}-01-01`, to: today };
    default:
      return { from: null, to: today };
  }
}

export function isFilterActive(f: ExpenseFilter): boolean {
  return tokens(f.text).length > 0 || f.categoryIds.length > 0 || f.min !== null || f.max !== null || f.date !== "all" || f.payment !== null;
}

/**
 * Filtreye uyan harcamalar, yeniden eskiye. Bugünden sonraki satırlar (gelecek taksitler)
 * dışarıda kalır. Alt sınır üst sınırdan büyükse ikisi yer değiştirir.
 */
export function filterExpenses(
  expenses: readonly Expense[],
  f: ExpenseFilter,
  categoryName: (id: string) => string,
  today: Day,
): Expense[] {
  const words = tokens(f.text);
  const cats = f.categoryIds.length ? new Set(f.categoryIds) : null;
  const [lo, hi] = f.min !== null && f.max !== null && f.min > f.max ? [f.max, f.min] : [f.min, f.max];
  const { from, to } = presetRange(f.date, today);
  const names = new Map<string, string>();
  const folded = (id: string) => {
    let n = names.get(id);
    if (n === undefined) names.set(id, (n = fold(categoryName(id))));
    return n;
  };

  return expenses
    .filter((e) => {
      if (e.date > to || (from && e.date < from)) return false;
      if (cats && !cats.has(e.categoryId)) return false;
      if (f.payment && paymentOf(e) !== f.payment) return false;
      if (lo !== null && e.amount < lo) return false;
      if (hi !== null && e.amount > hi) return false;
      if (words.length) {
        const hay = `${fold(e.title ?? "")} ${fold(e.note ?? "")} ${folded(e.categoryId)}`;
        if (!words.every((w) => hay.includes(w))) return false;
      }
      return true;
    })
    .sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? 1 : -1));
}

/** Sonuçları aylara böler (yeniden eskiye), her ayın toplamıyla. */
export function groupByMonth(expenses: readonly Expense[]): { month: MonthKey; total: Kurus; items: Expense[] }[] {
  const groups: { month: MonthKey; total: Kurus; items: Expense[] }[] = [];
  for (const e of expenses) {
    const month = monthOf(e.date);
    let g = groups.at(-1);
    if (!g || g.month !== month) groups.push((g = { month, total: 0, items: [] }));
    g.items.push(e);
    g.total += e.amount;
  }
  return groups;
}
