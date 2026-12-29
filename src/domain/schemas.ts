import { z } from "zod";
import { isValidDay } from "./dates";

// Zod'un `new Function` ile hızlandırmasını kapat: yayındaki CSP eval'e izin vermiyor ve
// deneme bile konsola ihlal raporu düşürüyor. Şemalar oluşturulmadan önce çalışmalı;
// backup.ts'teki şemalar da bu modülü içe aktardığı için sonradan oluşur.
z.config({ jitless: true });

/**
 * Yalnızca olaylar ve kullanıcının girdiği değerler saklanır. Bakiye, getiri,
 * oran, altın değeri ve kumbara boşluğu her okumada bunlardan hesaplanır.
 * Tutarlar kuruş cinsinden tamsayı, tarihler YYYY-MM-DD.
 */

export const Id = z.uuid();
export const Day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(isValidDay, "Geçersiz tarih");
export const Kurus = z.number().int();
/** Gram miktarı: sonlu ve sıfırdan farklı. */
const Grams = z.number().finite();

export const Category = z.object({
  id: Id,
  name: z.string().trim().min(1).max(32),
  icon: z.string(),
  order: z.number(),
  monthlyBudget: Kurus.nonnegative().nullable(),
  archived: z.boolean(), // silinen kategori arşivlenir, geçmiş bozulmaz
});
export type Category = z.infer<typeof Category>;

export const EXPENSE_TITLE_MAX = 60;
export const EXPENSE_NOTE_MAX = 500;

export const Expense = z.object({
  id: Id,
  date: Day,
  amount: Kurus.positive(),
  categoryId: Id,
  /** Kısa başlık ("Migros", "Kira"); yoksa kategori adı gösterilir. */
  title: z.string().max(EXPENSE_TITLE_MAX).optional(),
  /** Serbest, çok satırlı açıklama. */
  note: z.string().max(EXPENSE_NOTE_MAX).optional(),
  source: z.enum(["manual", "statement"]).default("manual"),
  /** Taksitli alışverişin bir taksidi. Plan, aynı planId'li satırların toplamıdır. */
  installment: z
    .object({
      planId: Id,
      index: z.number().int().min(1),
      count: z.number().int().min(2).max(36),
      total: Kurus.positive(),
    })
    .refine((i) => i.index <= i.count, "Taksit sırası sayıyı aşamaz")
    .optional(),
  /** Düzenli ödemeden eklendiyse ödemenin kimliği. */
  recurringId: Id.optional(),
  /** Ödeme türü. Yoksa kart (eski kayıtlar). Nakit harcama cüzdandan düşer; taksitli olamaz. */
  payment: z.enum(["card", "cash"]).optional(),
  /** Kaydın girildiği an (ms). Aynı günün harcamalarını sıralar; eski kayıtlarda yok. */
  createdAt: z.number().int().nonnegative().optional(),
})
  .refine((e) => !(e.payment === "cash" && e.installment), { message: "Nakit harcama taksitli olamaz", path: ["payment"] });
export type Expense = z.infer<typeof Expense>;

const Month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

/**
 * Düzenli ödeme (kira, abonelik, fatura): her ay `day`. günü (kısa ayda ayın son günü)
 * `amount` tutarında harcama doğar. `lastMonth` en son eklenen ya da atlanan ay; ondan
 * sonraki aylar sırayla bekler. `auto` ise vadesi gelen ay sormadan eklenir.
 */
export const Recurring = z.object({
  id: Id,
  name: z.string().trim().min(1).max(32),
  amount: Kurus.positive(),
  categoryId: Id,
  day: z.number().int().min(1).max(31),
  startMonth: Month,
  lastMonth: Month.nullable(),
  auto: z.boolean(),
  /** Kartla ödeniyorsa eklenen harcama kart ekstresine yazılır; yoksa hesaptan ödenmiş sayılır. */
  card: z.boolean().optional(),
  createdAt: z.number().int().nonnegative(),
});
export type Recurring = z.infer<typeof Recurring>;

export const Account = z.object({
  id: Id,
  kind: z.enum(["profitShare", "gold", "cash"]),
  name: z.string(),
});
export type Account = z.infer<typeof Account>;

export const BalanceSnapshot = z.object({
  id: Id,
  accountId: Id,
  date: Day,
  balance: Kurus.nonnegative(),
});
export type BalanceSnapshot = z.infer<typeof BalanceSnapshot>;

export const MOVEMENT_NOTE_MAX = 40;

const Deposit = z.object({
  type: z.literal("deposit"),
  id: Id,
  date: Day,
  accountId: Id,
  amount: Kurus.positive(),
  potId: Id.nullable(),
  /** Kısa açıklama ("Maaş", "Hediye"); cüzdana elden gelen nakitte kullanılır. */
  note: z.string().trim().max(MOVEMENT_NOTE_MAX).optional(),
});
const Withdraw = z.object({
  type: z.literal("withdraw"),
  id: Id,
  date: Day,
  accountId: Id,
  amount: Kurus.positive(),
  potId: Id.nullable(),
});
const Transfer = z
  .object({
    type: z.literal("transfer"),
    id: Id,
    date: Day,
    fromAccountId: Id,
    toAccountId: Id,
    amount: Kurus.positive(),
    goldGrams: Grams.positive().optional(),
    pricePerGram: Kurus.positive().optional(),
  })
  .refine((t) => t.fromAccountId !== t.toAccountId, {
    message: "Kaynak ve hedef hesap aynı olamaz",
    path: ["toAccountId"],
  })
  .refine((t) => (t.goldGrams === undefined) === (t.pricePerGram === undefined), {
    message: "Gram ve gram fiyatı birlikte girilmeli",
    path: ["pricePerGram"],
  });

export const Movement = z.discriminatedUnion("type", [Deposit, Withdraw, Transfer]);
export type Movement = z.infer<typeof Movement>;
export type DepositMovement = z.infer<typeof Deposit>;
export type WithdrawMovement = z.infer<typeof Withdraw>;
export type TransferMovement = z.infer<typeof Transfer>;

/** Aktarımdan bağımsız alım/satım da olabilir (ör. nakitle altın). Satışta gram negatif. */
export const GoldTrade = z.object({
  id: Id,
  date: Day,
  grams: Grams.refine((g) => g !== 0, "Gram sıfır olamaz"),
  pricePerGram: Kurus.positive(),
  movementId: Id.nullable(),
});
export type GoldTrade = z.infer<typeof GoldTrade>;

export const GoldPrice = z.object({
  id: Id,
  date: Day,
  pricePerGram: Kurus.positive(),
});
export type GoldPrice = z.infer<typeof GoldPrice>;

/** Kumbara */
export const Pot = z.object({
  id: Id,
  name: z.string().trim().min(1).max(32),
  kind: z.enum(["saving", "purchase"]),
  target: Kurus.positive(),
  style: z.enum(["dark", "violet", "indigo"]),
  accountId: Id,
  archived: z.boolean(),
  /** Oluşturulma anı (ms); kartlar bu sırayla dizilir. */
  createdAt: z.number().int().nonnegative().optional(),
});
export type Pot = z.infer<typeof Pot>;

/** Kumbaraya ekleme (+) ya da çıkarma (−). */
export const PotAllocation = z.object({
  id: Id,
  date: Day,
  potId: Id,
  amount: Kurus.refine((n) => n !== 0, "Tutar sıfır olamaz"),
  movementId: Id.nullable(),
});
export type PotAllocation = z.infer<typeof PotAllocation>;
