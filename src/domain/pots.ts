import { addMonths, monthOf, type Day } from "./dates";
import type { Kurus } from "./money";
import type { PotAllocation } from "./schemas";

/**
 * Kumbaralar: hesap bakiyesinin hedeflere sanal olarak ayrılması.
 * Değişmez kural: kumbaraların toplamı hesap bakiyesini geçemez ve hiçbir kumbara eksiye düşemez.
 */

type AllocationLike = Pick<PotAllocation, "potId" | "amount" | "date">;

/** Bir kumbaradaki tutar = o kumbaranın ayırmalarının toplamı. */
export function potBalance(allocations: readonly AllocationLike[], potId: string): Kurus {
  let total = 0;
  for (const a of allocations) if (a.potId === potId) total += a.amount;
  return total;
}

export function potBalances(allocations: readonly AllocationLike[]): Map<string, Kurus> {
  const map = new Map<string, Kurus>();
  for (const a of allocations) map.set(a.potId, (map.get(a.potId) ?? 0) + a.amount);
  return map;
}

export function allocatedTotal(allocations: readonly AllocationLike[]): Kurus {
  let total = 0;
  for (const a of allocations) total += a.amount;
  return total;
}

/** Ayrılmamış bakiye = tahmini hesap bakiyesi − bütün kumbaraların toplamı. */
export function unallocated(accountBalance: Kurus, allocations: readonly AllocationLike[]): Kurus {
  return accountBalance - allocatedTotal(allocations);
}

export type PotViolation =
  | { kind: "exceedsBalance"; allocated: Kurus; balance: Kurus }
  | { kind: "negativePot"; potId: string; balance: Kurus };

export class PotInvariantError extends Error {
  constructor(readonly violation: PotViolation) {
    super(
      violation.kind === "exceedsBalance"
        ? "Kumbaraların toplamı hesap bakiyesini geçemez."
        : "Kumbara tutarı eksiye düşemez.",
    );
    this.name = "PotInvariantError";
  }
}

/** Kural ihlalini döner; yoksa null. */
export function checkPots(accountBalance: Kurus, allocations: readonly AllocationLike[]): PotViolation | null {
  for (const [potId, balance] of potBalances(allocations)) {
    if (balance < 0) return { kind: "negativePot", potId, balance };
  }
  const allocated = allocatedTotal(allocations);
  if (allocated > accountBalance) return { kind: "exceedsBalance", allocated, balance: accountBalance };
  return null;
}

/** repo.ts yazmadan önce bunu çağırır. */
export function assertPots(accountBalance: Kurus, allocations: readonly AllocationLike[]): void {
  const v = checkPots(accountBalance, allocations);
  if (v) throw new PotInvariantError(v);
}

/**
 * Çekim planı: tutar ayrılmamış bakiyeye sığıyorsa kumbaralara dokunulmaz;
 * sığmıyorsa `shortfall` kadarının hangi kumbara(lar)dan düşüleceği kullanıcıya sorulur.
 */
export function planWithdrawal(amount: Kurus, unallocatedBalance: Kurus): { fromUnallocated: Kurus; shortfall: Kurus } {
  const free = Math.max(0, unallocatedBalance);
  const fromUnallocated = Math.min(amount, free);
  return { fromUnallocated, shortfall: amount - fromUnallocated };
}

export type PotDraw = { potId: string; amount: Kurus };

/** Kullanıcının seçtiği kumbara dağılımını doğrular. Hata mesajı ya da null döner. */
export function validateWithdrawalSplit(
  shortfall: Kurus,
  draws: readonly PotDraw[],
  balances: ReadonlyMap<string, Kurus>,
): string | null {
  const seen = new Set<string>();
  let sum = 0;
  for (const d of draws) {
    if (seen.has(d.potId)) return "Aynı kumbara birden fazla seçilemez.";
    seen.add(d.potId);
    if (!Number.isInteger(d.amount) || d.amount <= 0) return "Kumbaradan düşülecek tutar sıfırdan büyük olmalı.";
    if (d.amount > (balances.get(d.potId) ?? 0)) return "Kumbaradan, içindekinden fazla düşülemez.";
    sum += d.amount;
  }
  if (sum !== shortfall) return "Kumbaralardan düşülen toplam, eksik kalan tutara eşit olmalı.";
  return null;
}

export function potProgress(current: Kurus, target: Kurus): number {
  if (target <= 0) return 1;
  return Math.min(1, Math.max(0, current / target));
}

export const FORECAST_WINDOW_MONTHS = 3;

/**
 * Tahmini bitiş (ay): kalan tutar ÷ son 3 ayın (cari ay dahil) ortalama aylık
 * net ayrıması, yukarı yuvarlanmış. Hedefe ulaşıldıysa 0; ortalama sıfır ya da
 * negatifse null ("Tahmin yok").
 */
export function forecastMonths(
  target: Kurus,
  allocationsForPot: readonly AllocationLike[],
  today: Day,
): number | null {
  const current = allocatedTotal(allocationsForPot.filter((a) => a.date <= today));
  const remaining = target - current;
  if (remaining <= 0) return 0;

  const thisMonth = monthOf(today);
  const firstMonth = addMonths(thisMonth, -(FORECAST_WINDOW_MONTHS - 1));
  let net = 0;
  for (const a of allocationsForPot) {
    const m = monthOf(a.date);
    if (m >= firstMonth && m <= thisMonth && a.date <= today) net += a.amount;
  }
  const avg = net / FORECAST_WINDOW_MONTHS;
  if (avg <= 0) return null;
  return Math.ceil(remaining / avg);
}

/** Bu ekleme kumbarayı hedefine ilk kez ulaştırdı mı? */
export function reachesTarget(before: Kurus, after: Kurus, target: Kurus): boolean {
  return target > 0 && before < target && after >= target;
}
