import { addMonths, lastDayOfMonth, toEpochDay, type Day, type MonthKey } from "./dates";
import type { Kurus } from "./money";
import type { Movement } from "./schemas";

/**
 * Kâr payı hesabının getirisi.
 *
 * Kurallar:
 * - Bakiye girişi (snapshot) o günün SONUNDAKİ bakiyedir; o günün akışlarını içerir.
 * - Bir dönem (d₀, d₁] aralığıdır: d₀ günündeki akışlar önceki döneme aittir.
 * - Akış işareti hesap açısındandır: yatırma ve gelen aktarım +, çekme ve giden aktarım −.
 */

export type Flow = { date: Day; amount: Kurus };
export type Snapshot = { date: Day; balance: Kurus };

export type PeriodReturn = {
  start: Day;
  end: Day;
  days: number;
  startBalance: Kurus;
  endBalance: Kurus;
  /** Dönem içindeki akışların toplamı. */
  netFlow: Kurus;
  /** P: dönemin kâr payı. */
  profit: Kurus;
  /** r: Modified Dietz dönem getirisi. Payda ≤ 0 ise null. */
  rate: number | null;
  annualRate: number | null;
  dailyRate: number | null;
};

/** Hareketlerden bir hesabın işaretli akışlarını çıkarır. */
export function accountFlows(movements: readonly Movement[], accountId: string): Flow[] {
  const flows: Flow[] = [];
  for (const m of movements) {
    switch (m.type) {
      case "deposit":
        if (m.accountId === accountId) flows.push({ date: m.date, amount: m.amount });
        break;
      case "withdraw":
        if (m.accountId === accountId) flows.push({ date: m.date, amount: -m.amount });
        break;
      case "transfer":
        if (m.fromAccountId === accountId) flows.push({ date: m.date, amount: -m.amount });
        if (m.toAccountId === accountId) flows.push({ date: m.date, amount: m.amount });
        break;
    }
  }
  return flows;
}

/** Tarihe göre sıralar; aynı gün birden fazla giriş varsa sonuncusu geçerlidir. */
export function normalizeSnapshots(snapshots: readonly Snapshot[]): Snapshot[] {
  const byDay = new Map<Day, Snapshot>();
  for (const s of snapshots) byDay.set(s.date, s);
  return [...byDay.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
}

/** r'den yıllık ve günlük bileşik oran. 1 + r ≤ 0 ise tanımsız. */
export function compoundRates(rate: number, days: number): { annualRate: number; dailyRate: number } | null {
  if (days <= 0 || 1 + rate <= 0) return null;
  return {
    annualRate: Math.pow(1 + rate, 365 / days) - 1,
    dailyRate: Math.pow(1 + rate, 1 / days) - 1,
  };
}

/**
 * Modified Dietz:
 *   P = B₁ − B₀ − ΣFᵢ,  wᵢ = (d₁ − tᵢ) / D,  r = P / (B₀ + Σ wᵢFᵢ)
 * Yalnızca d₀ < tᵢ ≤ d₁ olan akışlar sayılır.
 */
export function modifiedDietz(start: Snapshot, end: Snapshot, flows: readonly Flow[]): PeriodReturn {
  const d0 = toEpochDay(start.date);
  const d1 = toEpochDay(end.date);
  const D = d1 - d0;
  if (D <= 0) throw new Error(`Dönem en az bir gün olmalı: ${start.date} → ${end.date}`);

  let netFlow = 0;
  let weighted = 0;
  for (const f of flows) {
    const t = toEpochDay(f.date);
    if (t <= d0 || t > d1) continue;
    netFlow += f.amount;
    weighted += ((d1 - t) / D) * f.amount;
  }

  const profit = end.balance - start.balance - netFlow;
  const denominator = start.balance + weighted;
  const rate = denominator > 0 ? profit / denominator : null;
  const rates = rate === null ? null : compoundRates(rate, D);

  return {
    start: start.date,
    end: end.date,
    days: D,
    startBalance: start.balance,
    endBalance: end.balance,
    netFlow,
    profit,
    rate,
    annualRate: rates?.annualRate ?? null,
    dailyRate: rates?.dailyRate ?? null,
  };
}

/** Ardışık her bakiye girişi çifti için bir dönem. Her dönem yalnızca kendi akışlarıyla hesaplanır. */
export function periods(snapshots: readonly Snapshot[], flows: readonly Flow[]): PeriodReturn[] {
  const snaps = normalizeSnapshots(snapshots);
  const out: PeriodReturn[] = [];
  for (let i = 1; i < snaps.length; i++) {
    out.push(modifiedDietz(snaps[i - 1]!, snaps[i]!, flows));
  }
  return out;
}

function flowsByEpochDay(flows: readonly Flow[]): Map<number, Kurus> {
  const map = new Map<number, Kurus>();
  for (const f of flows) {
    const t = toEpochDay(f.date);
    map.set(t, (map.get(t) ?? 0) + f.amount);
  }
  return map;
}

/** from gününün sonundaki bakiyeden to gününün sonuna gün gün ilerler (ondalıklı). */
function stepForward(balance: number, from: Day, to: Day, dailyRate: number, byDay: Map<number, Kurus>): number {
  const start = toEpochDay(from);
  const end = toEpochDay(to);
  let b = balance;
  for (let d = start + 1; d <= end; d++) {
    b = b * (1 + dailyRate) + (byDay.get(d) ?? 0);
  }
  return b;
}

/**
 * Bir günün sonundaki bakiye.
 * - O gün bakiye girişi varsa o değer.
 * - İki giriş arasındaysa, öncekinden o dönemin günlük oranıyla ilerlenir.
 * - Son girişten sonraysa, son dönemin günlük oranıyla ilerlenir (dönem yoksa oran 0).
 * - İlk girişten önceyse ya da hiç giriş yoksa null.
 */
export function balanceOn(snapshots: readonly Snapshot[], flows: readonly Flow[], day: Day): Kurus | null {
  const snaps = normalizeSnapshots(snapshots);
  if (snaps.length === 0) return null;

  let prevIdx = -1;
  for (let i = 0; i < snaps.length; i++) {
    if (snaps[i]!.date <= day) prevIdx = i;
    else break;
  }
  if (prevIdx === -1) return null;
  const prev = snaps[prevIdx]!;
  if (prev.date === day) return prev.balance;

  const next = snaps[prevIdx + 1];
  let g = 0;
  if (next) {
    g = modifiedDietz(prev, next, flows).dailyRate ?? 0;
  } else if (prevIdx > 0) {
    g = modifiedDietz(snaps[prevIdx - 1]!, prev, flows).dailyRate ?? 0;
  }
  return Math.round(stepForward(prev.balance, prev.date, day, g, flowsByEpochDay(flows)));
}

export type BalanceEstimate =
  | { status: "empty" }
  /** Tek giriş var: bakiye + akışlar, birikim eklenmez. */
  | { status: "noRate"; balance: Kurus; lastSnapshot: Snapshot }
  /** Bugün giriş yapılmış: tam değer. */
  | { status: "exact"; balance: Kurus; lastSnapshot: Snapshot; lastPeriod: PeriodReturn | null }
  /** Son girişten ileri hesap: arayüzde "≈" ile gösterilir. */
  | { status: "estimated"; balance: Kurus; lastSnapshot: Snapshot; lastPeriod: PeriodReturn; dailyRate: number };

/** Tahmini bugünkü bakiye. Bugünden sonraki giriş ve akışlar yok sayılır. */
export function estimateBalance(snapshots: readonly Snapshot[], flows: readonly Flow[], today: Day): BalanceEstimate {
  const snaps = normalizeSnapshots(snapshots).filter((s) => s.date <= today);
  const last = snaps.at(-1);
  if (!last) return { status: "empty" };

  const pastFlows = flows.filter((f) => f.date <= today);
  const ps = periods(snaps, pastFlows);
  const lastPeriod = ps.at(-1) ?? null;

  if (last.date === today) return { status: "exact", balance: last.balance, lastSnapshot: last, lastPeriod };

  const byDay = flowsByEpochDay(pastFlows);
  if (!lastPeriod || lastPeriod.dailyRate === null) {
    return { status: "noRate", balance: Math.round(stepForward(last.balance, last.date, today, 0, byDay)), lastSnapshot: last };
  }
  const g = lastPeriod.dailyRate;
  return {
    status: "estimated",
    balance: Math.round(stepForward(last.balance, last.date, today, g, byDay)),
    lastSnapshot: last,
    lastPeriod,
    dailyRate: g,
  };
}

/** "Gerçekleşen yıllık": son dönemin yıllık oranı. */
export function realizedAnnualRate(snapshots: readonly Snapshot[], flows: readonly Flow[]): number | null {
  return periods(snapshots, flows).at(-1)?.annualRate ?? null;
}

export type MonthlyProfit = {
  month: MonthKey;
  /** Önceki ayın son günü sonundaki bakiye. */
  startBalance: Kurus;
  /** Ayın son günü (cari ayda bugün) sonundaki bakiye. */
  endBalance: Kurus;
  deposited: Kurus;
  withdrawn: Kurus;
  profit: Kurus;
  /** Uçlardan biri bakiye girişi değil, ileri/ara hesapla bulunduysa true. */
  estimated: boolean;
  /** İlk bakiye girişi ayın içindeyse ay, o girişten başlar. */
  partial: boolean;
};

/**
 * Aylık kâr payı = ay sonu − ay başı − ay içi akışlar.
 * Pencere (önceki ayın son günü, bu ayın son günü] olduğundan aylar boşluksuz ve
 * çakışmasız yan yana gelir; ay içi akışlar tam takvim ayıdır. Çekilen para
 * getiriden düşülmez, `withdrawn` olarak ayrı verilir.
 */
export function monthlyProfit(
  snapshots: readonly Snapshot[],
  flows: readonly Flow[],
  month: MonthKey,
  today: Day,
): MonthlyProfit | null {
  const startDay = lastDayOfMonth(addMonths(month, -1));
  const monthEnd = lastDayOfMonth(month);
  const endDay = monthEnd < today ? monthEnd : today;
  if (endDay <= startDay) return null;

  const snaps = normalizeSnapshots(snapshots).filter((s) => s.date <= today);
  const pastFlows = flows.filter((f) => f.date <= today);

  // Ay başında henüz bakiye girişi yoksa ama ilk giriş bu ayın içindeyse, ay o girişten başlar.
  let windowStart = startDay;
  let startBalance = balanceOn(snaps, pastFlows, startDay);
  let partial = false;
  if (startBalance === null) {
    const first = snaps[0];
    if (!first || first.date > endDay) return null;
    windowStart = first.date;
    startBalance = first.balance;
    partial = true;
  }
  const endBalance = balanceOn(snaps, pastFlows, endDay);
  if (endBalance === null) return null;

  let deposited = 0;
  let withdrawn = 0;
  for (const f of pastFlows) {
    if (f.date <= windowStart || f.date > endDay) continue;
    if (f.amount > 0) deposited += f.amount;
    else withdrawn -= f.amount;
  }
  const snapDays = new Set(snaps.map((s) => s.date));

  return {
    month,
    startBalance,
    endBalance,
    deposited,
    withdrawn,
    profit: endBalance - startBalance - (deposited - withdrawn),
    estimated: !snapDays.has(windowStart) || !snapDays.has(endDay),
    partial,
  };
}

