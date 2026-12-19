import { CASH_ACCOUNT_ID, cashView, type CashExpense } from "./cash";
import { addMonths, lastDayOfMonth, monthOf, type Day, type MonthKey } from "./dates";
import { goldPosition, goldValue, latestPrice, monthPriceChange, unrealizedProfit, type GoldPosition } from "./gold";
import type { Kurus } from "./money";
import { netWorth, type NetWorth } from "./portfolio";
import { allocatedTotal, forecastMonths, potBalance, potProgress } from "./pots";
import {
  accountFlows,
  balanceOn,
  estimateBalance,
  monthlyProfit,
  periods,
  type BalanceEstimate,
  type MonthlyProfit,
  type PeriodReturn,
} from "./returns";
import type { BalanceSnapshot, GoldPrice, GoldTrade, Movement, Pot, PotAllocation } from "./schemas";

/** Ekranların ihtiyaç duyduğu her şey, ham kayıtlardan tek geçişte. */

export type LedgerData = {
  snapshots: BalanceSnapshot[];
  movements: Movement[];
  goldTrades: GoldTrade[];
  goldPrices: GoldPrice[];
  pots: Pot[];
  potAllocations: PotAllocation[];
  /** Nakit ödenmiş harcamalar (cüzdandan düşer). Eski testlerde yok: boş sayılır. */
  cashExpenses?: CashExpense[];
};

export type SeriesPoint = { label: MonthKey | "today"; date: Day; value: Kurus };

export type AccountView = {
  estimate: BalanceEstimate;
  /** Bugünkü (tahmini) bakiye; hiç giriş yoksa akışların toplamı. */
  balance: Kurus;
  hasSnapshot: boolean;
  periods: PeriodReturn[];
  annualRate: number | null;
  month: MonthlyProfit | null;
  /** Son 6 ay sonu + bugün. */
  series: SeriesPoint[];
  lastSnapshot: BalanceSnapshot | null;
};

export function accountView(l: LedgerData, accountId: string, today: Day): AccountView {
  const snaps = l.snapshots.filter((s) => s.accountId === accountId);
  const flows = accountFlows(l.movements, accountId).filter((f) => f.date <= today);
  const estimate = estimateBalance(snaps, flows, today);
  const ps = periods(
    snaps.filter((s) => s.date <= today),
    flows,
  );
  // Tahmin kuruş hassasiyetinde değildir: tam liraya AŞAĞI yuvarlanır. Ayrılmamış (serbest) tutar da
  // aşağı yuvarlandığından ekranda "serbest + kumbaralarda = bakiye" toplamı tutar.
  const balance =
    estimate.status === "empty"
      ? flows.reduce((s, f) => s + f.amount, 0)
      : estimate.status === "estimated"
        ? Math.floor(estimate.balance / 100) * 100
        : estimate.balance;

  const thisMonth = monthOf(today);
  const series: SeriesPoint[] = [];
  for (let i = 6; i >= 1; i--) {
    const m = addMonths(thisMonth, -i);
    const v = balanceOn(snaps, flows, lastDayOfMonth(m));
    if (v !== null) series.push({ label: m, date: lastDayOfMonth(m), value: v });
  }
  if (estimate.status !== "empty") series.push({ label: "today", date: today, value: balance });

  const sorted = [...snaps].filter((s) => s.date <= today).sort((a, b) => (a.date < b.date ? -1 : 1));
  return {
    estimate,
    balance,
    hasSnapshot: estimate.status !== "empty",
    periods: ps,
    annualRate: ps.at(-1)?.annualRate ?? null,
    month: monthlyProfit(snaps, flows, thisMonth, today),
    series,
    lastSnapshot: sorted.at(-1) ?? null,
  };
}

export type GoldView = {
  position: GoldPosition;
  price: GoldPrice | null;
  /** Gram fiyatı yoksa maliyet üzerinden (valuedAtCost). */
  value: Kurus;
  valuedAtCost: boolean;
  unrealized: Kurus | null;
  monthChange: number | null;
  /** Son 8 fiyat girişi, eskiden yeniye. */
  priceSeries: GoldPrice[];
};

export function goldView(l: LedgerData, today: Day): GoldView {
  const position = goldPosition(l.goldTrades, today);
  const price = latestPrice(l.goldPrices, today);
  const priceSeries = l.goldPrices
    .filter((p) => p.date <= today)
    .sort((a, b) => (a.date < b.date ? -1 : 1))
    .slice(-8);
  return {
    position,
    price,
    value: price ? goldValue(position.grams, price.pricePerGram) : position.costBasis,
    valuedAtCost: !price && position.grams > 0,
    unrealized: price ? unrealizedProfit(position, price.pricePerGram) : null,
    monthChange: monthPriceChange(l.goldPrices, monthOf(today), today),
    priceSeries,
  };
}

export type PotView = Pot & { balance: Kurus; progress: number; forecastMonths: number | null; forecastMonth: MonthKey | null };

export function potsView(l: LedgerData, accountId: string, accountBalance: Kurus, today: Day) {
  const potIds = new Set(l.pots.filter((p) => p.accountId === accountId).map((p) => p.id));
  const allocations = l.potAllocations.filter((a) => potIds.has(a.potId) && a.date <= today);
  const pots: PotView[] = l.pots
    .filter((p) => p.accountId === accountId && !p.archived)
    .sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0) || a.name.localeCompare(b.name, "tr"))
    .map((p) => {
      const own = allocations.filter((a) => a.potId === p.id);
      const balance = potBalance(own, p.id);
      const months = forecastMonths(p.target, own, today);
      return {
        ...p,
        balance,
        progress: potProgress(balance, p.target),
        forecastMonths: months,
        forecastMonth: months === null ? null : addMonths(monthOf(today), months),
      };
    });
  return { pots, allocated: allocatedTotal(allocations), unallocated: accountBalance - allocatedTotal(allocations) };
}

export function assetsView(l: LedgerData, accountId: string, today: Day) {
  const account = accountView(l, accountId, today);
  const gold = goldView(l, today);
  const cash = cashView(l.snapshots, l.movements, l.cashExpenses ?? [], CASH_ACCOUNT_ID, today);
  const worth: NetWorth = netWorth(account.balance, gold.value, cash.worth);
  // Kumbara kuralı repo'da kuruş hassasiyetindeki tahminle denetlenir; ayrılmamış tutar da ondan
  // hesaplanır ve tahminde tam liraya AŞAĞI yuvarlanır: ekranda görünenin tamamı her zaman ayrılabilir.
  const estimated = account.estimate.status === "estimated";
  const exact = account.estimate.status === "estimated" ? account.estimate.balance : account.balance;
  const pots = potsView(l, accountId, exact, today);
  return { account, gold, cash, worth, ...pots, unallocated: estimated ? Math.floor(pots.unallocated / 100) * 100 : pots.unallocated };
}

export type AssetsView = ReturnType<typeof assetsView>;
