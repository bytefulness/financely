import { accountView, potsView, type LedgerData } from "./assets";
import { CASH_ACCOUNT_ID, cashBalanceOn, cashFlows } from "./cash";
import { CALENDAR, inPeriod, periodOf, type Cutoff } from "./cycle";
import { addMonths, lastDayOfMonth, monthOf, type Day, type MonthKey } from "./dates";
import { budgetRatio, categoryTotals, changeRatio, monthlyBudget, totalOf } from "./expenses";
import { monthFrom, monthLabel, monthName } from "./format";
import { goldPosition, goldValue, latestPrice } from "./gold";
import { formatGrams, formatPercent, formatTL, type Kurus } from "./money";
import { accountFlows, estimateBalance, monthlyProfit, realizedAnnualRate, type Flow } from "./returns";
import type { BalanceSnapshot, Category, Expense } from "./schemas";

/**
 * Ay sonu raporu ve Claude'a yapıştırılacak özet. Saf: bütün girdiler parametre.
 * Özet metninde kişisel isim, not ya da gün tarihi yer almaz.
 */

type ExpenseLike = Pick<Expense, "date" | "amount" | "categoryId">;
type CategoryLike = Pick<Category, "id" | "name" | "monthlyBudget" | "archived">;

export type CategoryLine = { id: string; name: string; total: Kurus; prevTotal: Kurus; diff: Kurus };
export type Highlight = CategoryLine & { kind: "up" | "down" | "new" };

export type MonthReport = {
  month: MonthKey;
  /** Ay henüz bitmedi: rakamlar bugüne kadar. */
  partial: boolean;
  total: Kurus;
  prevTotal: Kurus;
  /** total − prevTotal. */
  diff: Kurus;
  change: number | null;
  budget: Kurus | null;
  budgetRatio: number | null;
  categories: CategoryLine[];
  /** Son 6 ay, eskiden yeniye; son eleman bu ay. */
  history: { month: MonthKey; total: Kurus }[];
  /** Harcaması olan aylar üzerinden ortalama (6 ay içinde). */
  historyAverage: Kurus;
  highlights: Highlight[];
  deposited: Kurus;
  withdrawn: Kurus;
  /** Net yatırım ÷ (net yatırım + harcama); net yatırım ≤ 0 ise 0. Hiç veri yoksa null. */
  savingsRate: number | null;
  worthStart: Kurus | null;
  worthEnd: Kurus | null;
  assetChange: Kurus | null;
  profit: Kurus | null;
  annualRate: number | null;
  gold: { grams: number; value: Kurus; pricePerGram: Kurus | null };
  pots: { name: string; kind: "saving" | "purchase"; balance: Kurus; target: Kurus; progress: number }[];
};

/** Hesap bakiyesi o günün sonunda. Giriş yoksa akışların toplamı; ilk giriş daha sonraysa bilinmiyor. */
function accountBalanceAt(snaps: readonly BalanceSnapshot[], flows: readonly Flow[], day: Day): Kurus | null {
  const upTo = flows.filter((f) => f.date <= day);
  if (snaps.length === 0) return upTo.reduce((s, f) => s + f.amount, 0);
  const est = estimateBalance(snaps, upTo, day);
  return est.status === "empty" ? null : est.balance;
}

export function netWorthAt(l: LedgerData, accountId: string, day: Day): Kurus | null {
  const snaps = l.snapshots.filter((s) => s.accountId === accountId);
  const account = accountBalanceAt(snaps, accountFlows(l.movements, accountId), day);
  if (account === null) return null;
  // O güne kadar fiyat girilmemişse altın maliyetinden sayılır (yoksa ilk fiyat girişi "varlık artışı" görünür).
  const position = goldPosition(l.goldTrades, day);
  const price = latestPrice(l.goldPrices, day);
  const cashSnaps = l.snapshots.filter((s) => s.accountId === CASH_ACCOUNT_ID);
  const cash = Math.max(0, cashBalanceOn(cashSnaps, cashFlows(l.movements, l.cashExpenses ?? [], CASH_ACCOUNT_ID), day));
  return Math.round(account + (price ? goldValue(position.grams, price.pricePerGram) : position.costBasis) + cash);
}

export function monthReport(input: {
  month: MonthKey;
  today: Day;
  expenses: readonly ExpenseLike[];
  categories: readonly CategoryLike[];
  ledger: LedgerData;
  accountId: string;
  /** Harcama dönemi kesim günü; varlık tarafı her zaman takvim ayıdır. */
  cutoff?: Cutoff;
}): MonthReport {
  const { month, today, expenses, categories, ledger: l, accountId, cutoff = CALENDAR } = input;
  const prev = addMonths(month, -1);
  const endDay = lastDayOfMonth(month) < today ? lastDayOfMonth(month) : today;
  const partial = periodOf(today, cutoff) === month;

  const visible = expenses.filter((e) => e.date <= today);
  const cur = inPeriod(visible, month, cutoff);
  const before = inPeriod(visible, prev, cutoff);
  const total = totalOf(cur);
  const prevTotal = totalOf(before);

  const names = new Map(categories.map((c) => [c.id, c.name]));
  const curBy = categoryTotals(cur);
  const prevBy = categoryTotals(before);
  const ids = new Set([...curBy.keys(), ...prevBy.keys()]);
  const lines: CategoryLine[] = [...ids].map((id) => {
    const t = curBy.get(id) ?? 0;
    const p = prevBy.get(id) ?? 0;
    return { id, name: names.get(id) ?? "Diğer", total: t, prevTotal: p, diff: t - p };
  });
  const categoryLines = lines.filter((c) => c.total > 0).sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, "tr"));

  // Öne çıkanlar: en çok artan, en çok azalan, yeni kategori (en fazla 3, tekrar yok).
  const highlights: Highlight[] = [];
  const used = new Set<string>();
  const hasPrev = prevTotal > 0;
  if (hasPrev) {
    const up = lines.filter((c) => c.prevTotal > 0 && c.diff > 0).sort((a, b) => b.diff - a.diff)[0];
    if (up) highlights.push({ ...up, kind: "up" }), used.add(up.id);
    const down = lines.filter((c) => c.diff < 0).sort((a, b) => a.diff - b.diff)[0];
    if (down) highlights.push({ ...down, kind: "down" }), used.add(down.id);
    const fresh = lines.filter((c) => c.prevTotal === 0 && c.total > 0 && !used.has(c.id)).sort((a, b) => b.total - a.total)[0];
    if (fresh) highlights.push({ ...fresh, kind: "new" });
  }

  const history = Array.from({ length: 6 }, (_, i) => {
    const m = addMonths(month, i - 5);
    return { month: m, total: totalOf(inPeriod(visible, m, cutoff)) };
  });
  const withSpend = history.filter((h) => h.total > 0);
  const historyAverage = withSpend.length ? Math.round(withSpend.reduce((s, h) => s + h.total, 0) / withSpend.length) : 0;

  // Hesaba giren/çıkan para (altın aktarımları iç hareket sayılmaz; cüzdana çekilen para çekim sayılır,
  // harcandığında harcama olarak ayrıca görünür).
  let deposited = 0;
  let withdrawn = 0;
  for (const m of l.movements) {
    if (m.date > endDay || monthOf(m.date) !== month) continue;
    if (m.type === "deposit" && m.accountId === accountId) deposited += m.amount;
    if (m.type === "withdraw" && m.accountId === accountId) withdrawn += m.amount;
    if (m.type === "transfer" && m.fromAccountId === accountId && m.toAccountId === CASH_ACCOUNT_ID) withdrawn += m.amount;
    if (m.type === "transfer" && m.toAccountId === accountId && m.fromAccountId === CASH_ACCOUNT_ID) deposited += m.amount;
  }
  const net = deposited - withdrawn;
  const hasMoney = deposited > 0 || withdrawn > 0 || total > 0;
  const savingsRate = !hasMoney ? null : net <= 0 ? 0 : net / (net + total);

  const worthStart = netWorthAt(l, accountId, lastDayOfMonth(prev));
  const worthEnd = netWorthAt(l, accountId, endDay);

  const snaps = l.snapshots.filter((s) => s.accountId === accountId && s.date <= endDay);
  const flows = accountFlows(l.movements, accountId).filter((f) => f.date <= endDay);
  const mp = monthlyProfit(snaps, flows, month, today);
  const annualRate = realizedAnnualRate(snaps, flows);

  const position = goldPosition(l.goldTrades, endDay);
  const grams = position.grams;
  const price = latestPrice(l.goldPrices, endDay);
  const accountNow = accountView(l, accountId, endDay).balance;
  const pots = potsView(l, accountId, accountNow, endDay).pots.map((p) => ({
    name: p.name,
    kind: p.kind,
    balance: p.balance,
    target: p.target,
    progress: p.progress,
  }));

  const budget = monthlyBudget(categories);
  return {
    month,
    partial,
    total,
    prevTotal,
    diff: total - prevTotal,
    change: changeRatio(total, prevTotal),
    budget,
    budgetRatio: budgetRatio(total, budget),
    categories: categoryLines,
    history,
    historyAverage,
    highlights,
    deposited,
    withdrawn,
    savingsRate,
    worthStart,
    worthEnd,
    assetChange: worthStart !== null && worthEnd !== null ? worthEnd - worthStart : null,
    // Oran yoksa (tek giriş) kâr payı bilinmez.
    profit: mp && annualRate !== null ? Math.round(mp.profit) : null,
    annualRate,
    gold: { grams, value: price ? goldValue(grams, price.pricePerGram) : position.costBasis, pricePerGram: price?.pricePerGram ?? null },
    pots,
  };
}

/** "Ekim'den ₺1.850 az" / "Ekim'den ₺1.850 fazla" / "Ekim'le aynı". */
export function diffSentence(r: Pick<MonthReport, "month" | "diff" | "prevTotal">): string | null {
  if (r.prevTotal === 0) return null;
  const prev = addMonths(r.month, -1);
  if (r.diff === 0) return `${monthName(prev)} ile aynı`;
  return `${monthFrom(prev)} ${formatTL(Math.abs(r.diff))} ${r.diff < 0 ? "az" : "fazla"}`;
}

/** Claude'a yapıştırmak için düz metin özet. İsim, not ve gün tarihi içermez. */
export function claudeSummary(r: MonthReport): string {
  const L: string[] = [];
  const tl = (k: Kurus) => formatTL(k);
  L.push(`${monthLabel(r.month)} kişisel finans özeti${r.partial ? " (ay devam ediyor, bugüne kadar)" : ""}. Tutarlar Türk lirası.`);
  L.push("");
  L.push("Harcama");
  let line = `- Toplam: ${tl(r.total)}`;
  if (r.prevTotal > 0) line += `; önceki ay ${tl(r.prevTotal)} (${formatPercent(r.change ?? 0, { sign: "always" })})`;
  L.push(line);
  if (r.budget !== null) L.push(`- Bütçe: ${tl(r.budget)}, kullanılan ${formatPercent(r.budgetRatio ?? 0, { digits: 0 })}`);
  if (r.categories.length) {
    L.push("- Kategoriler:");
    for (const c of r.categories) {
      const vs = c.prevTotal > 0 ? ` (önceki ay ${tl(c.prevTotal)})` : " (önceki ay yok)";
      L.push(`  - ${c.name}: ${tl(c.total)}${r.prevTotal > 0 ? vs : ""}`);
    }
  }
  const hist = r.history.filter((h) => h.total > 0);
  if (hist.length > 1) L.push(`- Son aylar: ${hist.map((h) => `${monthName(h.month)} ${tl(h.total)}`).join(", ")}; ortalama ${tl(r.historyAverage)}`);
  L.push("");
  L.push("Birikim ve varlıklar");
  L.push(`- Hesaba yatırılan ${tl(r.deposited)}, çekilen ${tl(r.withdrawn)}`);
  if (r.savingsRate !== null) L.push(`- Tasarruf oranı: ${formatPercent(r.savingsRate, { digits: 0 })} (net yatırım ÷ (net yatırım + harcama))`);
  const whole = { decimals: 0 } as const;
  if (r.assetChange !== null)
    L.push(`- Net varlık değişimi: ${formatTL(r.assetChange, { ...whole, sign: "always" })} (ay sonu ${formatTL(r.worthEnd!, whole)})`);
  if (r.profit !== null) L.push(`- Katılım hesabı kâr payı: ${formatTL(r.profit, { ...whole, sign: "always" })}`);
  if (r.annualRate !== null) L.push(`- Gerçekleşen yıllık getiri: ${formatPercent(r.annualRate)}`);
  if (r.gold.grams > 0) {
    L.push(
      `- Altın: ${formatGrams(r.gold.grams)}${r.gold.pricePerGram !== null ? `, değeri ${formatTL(r.gold.value, whole)} (gram ${tl(r.gold.pricePerGram)})` : ""}`,
    );
  }
  if (r.pots.length) {
    L.push("- Kumbaralar:");
    r.pots.forEach((p, i) => {
      L.push(`  - Kumbara ${i + 1} (${p.kind === "saving" ? "birikim" : "alınacak"}): ${tl(p.balance)} / ${tl(p.target)}, ${formatPercent(p.progress, { digits: 0 })}`);
    });
  }
  return L.join("\n");
}
