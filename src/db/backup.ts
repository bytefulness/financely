import { z } from "zod";
import { accountView } from "../domain/assets";
import type { Day } from "../domain/dates";
import { withRecurringTitle } from "../domain/expenses";
import { findOversell } from "../domain/gold";
import { checkPots } from "../domain/pots";
import { Account, BalanceSnapshot, Category, Expense, GoldPrice, GoldTrade, Movement, Pot, PotAllocation, Recurring } from "../domain/schemas";
import type { FinansDB } from "./db";
import { CASH_ACCOUNT_ID, GOLD_ACCOUNT_ID, OTHER_CATEGORY_ID, PROFIT_ACCOUNT_ID, cashAccount } from "./seed";

/**
 * JSON yedek. Dışa aktarma bütün tabloları olduğu gibi yazar; içe aktarma önce
 * her kaydı şemayla, sonra kayıtlar arası bağları ve kuralları doğrular. Bir şey
 * bozuksa hiçbir şey yazılmaz; geçerliyse mevcut veri tek işlemde değiştirilir.
 */

export const BACKUP_APP = "finans";
export const BACKUP_VERSION = 1;

const Data = z.object({
  categories: z.array(Category),
  expenses: z.array(Expense),
  accounts: z.array(Account),
  snapshots: z.array(BalanceSnapshot),
  movements: z.array(Movement),
  goldTrades: z.array(GoldTrade),
  goldPrices: z.array(GoldPrice),
  pots: z.array(Pot),
  potAllocations: z.array(PotAllocation),
  /** Sonradan eklendi; eski yedeklerde yok. */
  recurring: z.array(Recurring).default([]),
});
export type BackupData = z.infer<typeof Data>;

export const Backup = z.object({
  app: z.literal(BACKUP_APP),
  version: z.literal(BACKUP_VERSION),
  exportedAt: z.string(),
  data: Data,
});
export type Backup = z.infer<typeof Backup>;

const TABLES = ["categories", "expenses", "accounts", "snapshots", "movements", "goldTrades", "goldPrices", "pots", "potAllocations", "recurring"] as const;
type Table = (typeof TABLES)[number];
const TABLE_LABEL: Record<Table, string> = {
  categories: "kategori",
  expenses: "harcama",
  accounts: "hesap",
  snapshots: "bakiye girişi",
  movements: "hareket",
  goldTrades: "altın işlemi",
  goldPrices: "altın fiyatı",
  pots: "kumbara",
  potAllocations: "kumbara kaydı",
  recurring: "düzenli ödeme",
};

export async function exportBackup(db: FinansDB, now: Date = new Date()): Promise<Backup> {
  const rows = await db.transaction("r", TABLES.map((t) => db[t]), () => Promise.all(TABLES.map((t) => db[t].toArray())));
  const data = Object.fromEntries(TABLES.map((t, i) => [t, rows[i]])) as BackupData;
  return { app: BACKUP_APP, version: BACKUP_VERSION, exportedAt: now.toISOString(), data };
}

export function backupFileName(today: Day): string {
  return `finans-yedek-${today}.json`;
}

export type ParseResult = { ok: true; backup: Backup; counts: Record<Table, number> } | { ok: false; error: string };

/** Metni ya da çözülmüş JSON'u doğrular. Hata mesajları kullanıcıya gösterilir. */
export function parseBackup(input: string | unknown, today: Day): ParseResult {
  let raw: unknown = input;
  if (typeof input === "string") {
    try {
      raw = JSON.parse(input);
    } catch {
      return { ok: false, error: "Dosya JSON değil." };
    }
  }
  if (typeof raw !== "object" || raw === null || (raw as { app?: unknown }).app !== BACKUP_APP) {
    return { ok: false, error: "Bu dosya bir Finans yedeği değil." };
  }
  const version = (raw as { version?: unknown }).version;
  if (typeof version === "number" && version > BACKUP_VERSION) {
    return { ok: false, error: "Yedek, uygulamanın daha yeni bir sürümüyle alınmış. Önce uygulamayı güncelle." };
  }
  const parsed = Backup.safeParse(raw);
  if (!parsed.success) {
    const path = parsed.error.issues[0]!.path;
    const table = path[1] as Table;
    const where = path[0] === "data" && table in TABLE_LABEL && typeof path[2] === "number" ? `${TABLE_LABEL[table]} #${path[2] + 1}` : "";
    return { ok: false, error: `Yedekte geçersiz kayıt var${where ? ` (${where})` : ""}.` };
  }
  const backup = parsed.data;
  // Başlık alanından önce alınmış yedekler: düzenli ödeme adı notta.
  backup.data.expenses = backup.data.expenses.map(withRecurringTitle);
  // Cüzdandan önce alınmış yedekler: cüzdan hesabı yok.
  if (!backup.data.accounts.some((a) => a.id === CASH_ACCOUNT_ID)) backup.data.accounts.push(cashAccount());
  const problem = checkIntegrity(backup.data, today);
  if (problem) return { ok: false, error: problem };
  const counts = Object.fromEntries(TABLES.map((t) => [t, backup.data[t].length])) as Record<Table, number>;
  return { ok: true, backup, counts };
}

/** Kayıtlar arası bağlar ve iş kuralları. Sorun yoksa null. */
export function checkIntegrity(d: BackupData, today: Day): string | null {
  for (const t of TABLES) {
    const ids = new Set<string>();
    for (const r of d[t]) {
      if (ids.has(r.id)) return `Yedekte aynı kimlikle iki ${TABLE_LABEL[t]} var.`;
      ids.add(r.id);
    }
  }
  const categories = new Set(d.categories.map((c) => c.id));
  const accounts = new Set(d.accounts.map((a) => a.id));
  if (!categories.has(OTHER_CATEGORY_ID) || !accounts.has(PROFIT_ACCOUNT_ID) || !accounts.has(GOLD_ACCOUNT_ID) || !accounts.has(CASH_ACCOUNT_ID)) {
    return "Yedekte temel kayıtlar (Diğer kategorisi, hesaplar) eksik.";
  }
  const pots = new Set(d.pots.map((p) => p.id));
  const movements = new Set(d.movements.map((m) => m.id));

  if (d.expenses.some((e) => !categories.has(e.categoryId))) return "Bir harcamanın kategorisi yedekte yok.";
  if (d.recurring.some((r) => !categories.has(r.categoryId))) return "Bir düzenli ödemenin kategorisi yedekte yok.";
  if (d.snapshots.some((s) => !accounts.has(s.accountId))) return "Bir bakiye girişinin hesabı yedekte yok.";
  if (d.pots.some((p) => !accounts.has(p.accountId))) return "Bir kumbaranın hesabı yedekte yok.";
  for (const m of d.movements) {
    const refs = m.type === "transfer" ? [m.fromAccountId, m.toAccountId] : [m.accountId];
    if (refs.some((a) => !accounts.has(a))) return "Bir hareketin hesabı yedekte yok.";
    if (m.type !== "transfer" && m.potId && !pots.has(m.potId)) return "Bir hareketin kumbarası yedekte yok.";
  }
  if (d.potAllocations.some((a) => !pots.has(a.potId))) return "Bir kumbara kaydının kumbarası yedekte yok.";
  if (d.potAllocations.some((a) => a.movementId && !movements.has(a.movementId))) return "Bir kumbara kaydının hareketi yedekte yok.";
  if (d.goldTrades.some((t) => t.movementId && !movements.has(t.movementId))) return "Bir altın işleminin hareketi yedekte yok.";

  if (findOversell(d.goldTrades)) return "Yedekte elde bulunandan fazla altın satışı var.";
  for (const accountId of new Set(d.pots.map((p) => p.accountId))) {
    const ids = new Set(d.pots.filter((p) => p.accountId === accountId).map((p) => p.id));
    const allocations = d.potAllocations.filter((a) => ids.has(a.potId) && a.date <= today);
    const balance = accountView(d, accountId, today).balance;
    if (checkPots(balance, allocations)) return "Yedekte kumbaralar hesap bakiyesiyle tutarsız.";
  }
  return null;
}

/** Mevcut verinin yerine yedeği yazar (tek işlem: ya hepsi ya hiçbiri). */
export async function restoreBackup(db: FinansDB, backup: Backup): Promise<void> {
  await db.transaction("rw", TABLES.map((t) => db[t]), async () => {
    for (const t of TABLES) await db[t].clear();
    for (const t of TABLES) await (db[t] as unknown as { bulkAdd(rows: unknown[]): Promise<unknown> }).bulkAdd(backup.data[t]);
  });
}
