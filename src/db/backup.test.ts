import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { BACKUP_VERSION, backupFileName, exportBackup, parseBackup, restoreBackup, type Backup } from "./backup";
import { FinansDB } from "./db";
import { createRepo, type Repo } from "./repo";
import { CASH_ACCOUNT_ID, OTHER_CATEGORY_ID } from "./seed";

const TODAY = "2026-12-17";
const TL = (n: number) => Math.round(n * 100);

let db: FinansDB;
let repo: Repo;
const extra: FinansDB[] = [];

beforeEach(async () => {
  db = new FinansDB(`backup-${crypto.randomUUID()}`);
  await db.open();
  repo = createRepo(db, { today: () => TODAY });
});

afterEach(async () => {
  await db.delete();
  await Promise.all(extra.splice(0).map((d) => d.delete()));
});

async function freshDb() {
  const d = new FinansDB(`backup-${crypto.randomUUID()}`);
  await d.open();
  extra.push(d);
  return d;
}

/** Her tabloda en az bir kayıt olan küçük bir defter. */
async function fill() {
  await repo.addExpense({ date: "2026-12-01", amount: TL(842.5), categoryId: OTHER_CATEGORY_ID, note: "Not" });
  await repo.setBalance({ date: "2026-11-30", balance: TL(100_000) });
  const pot = await repo.addPot({ name: "Tatil", kind: "saving", target: TL(30_000), style: "violet" });
  await repo.deposit({ date: "2026-12-05", amount: TL(5_000), potId: pot.id });
  await repo.transferToGold({ date: "2026-12-06", grams: 2, pricePerGram: TL(3_000) });
  await repo.setGoldPrice({ date: "2026-12-10", pricePerGram: TL(3_100) });
  await repo.allocate({ potId: pot.id, date: "2026-12-11", amount: TL(1_000) });
  await repo.addRecurring({ name: "Kira", amount: TL(20_000), categoryId: OTHER_CATEGORY_ID, day: 5, auto: false });
}

const roundTrip = (b: Backup) => JSON.parse(JSON.stringify(b)) as unknown;

describe("yedek", () => {
  it("cüzdandan önce alınmış yedek açılır, cüzdan hesabı eklenir; nakit harcama korunur", async () => {
    await fill();
    await repo.addExpense({ date: "2026-12-02", amount: TL(80), categoryId: OTHER_CATEGORY_ID, payment: "cash" });
    const backup = roundTrip(await exportBackup(db)) as Backup;
    const withCash = parseBackup(backup, TODAY);
    expect(withCash.ok && withCash.backup.data.expenses.filter((e) => e.payment === "cash")).toHaveLength(1);
    backup.data.accounts = backup.data.accounts.filter((a) => a.id !== CASH_ACCOUNT_ID);
    const parsed = parseBackup(backup, TODAY);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.backup.data.accounts.map((a) => a.kind).sort()).toEqual(["cash", "gold", "profitShare"]);
  });

  it("başlık alanından önceki yedek: düzenli ödeme adı nottan başlığa taşınır", async () => {
    await fill();
    const backup = roundTrip(await exportBackup(db)) as Backup;
    const id = crypto.randomUUID();
    const rid = backup.data.recurring[0]!.id;
    backup.data.expenses.push({ id, date: "2026-12-05", amount: TL(20_000), categoryId: OTHER_CATEGORY_ID, note: "Kira", recurringId: rid, source: "manual" });
    const parsed = parseBackup(backup, TODAY);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const row = parsed.backup.data.expenses.find((e) => e.id === id)!;
    expect(row).toMatchObject({ title: "Kira" });
    expect(row.note).toBeUndefined();
    expect(parsed.backup.data.expenses.find((e) => e.id !== id)!.note).toBe("Not");
  });

  it("dışa aktar → JSON → doğrula → başka veritabanına geri yükle: aynı veri", async () => {
    await fill();
    const backup = await exportBackup(db, new Date("2026-12-17T10:00:00Z"));
    expect(backup).toMatchObject({ app: "finans", version: BACKUP_VERSION, exportedAt: "2026-12-17T10:00:00.000Z" });

    const parsed = parseBackup(JSON.stringify(backup), TODAY);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.counts).toMatchObject({ expenses: 1, snapshots: 1, movements: 2, goldTrades: 1, goldPrices: 2, pots: 1, potAllocations: 2, recurring: 1, categories: 8, accounts: 3 });

    const other = await freshDb();
    await other.expenses.add({ id: crypto.randomUUID(), date: "2026-01-01", amount: 1, categoryId: OTHER_CATEGORY_ID, source: "manual" });
    await restoreBackup(other, parsed.backup);
    const again = await exportBackup(other, new Date("2026-12-17T10:00:00Z"));
    const sortById = (b: Backup) =>
      Object.fromEntries(Object.entries(b.data).map(([k, rows]) => [k, [...rows].sort((x, y) => (x.id < y.id ? -1 : 1))]));
    expect(sortById(again)).toEqual(sortById(backup));
  });

  it("dosya adı", () => {
    expect(backupFileName(TODAY)).toBe("finans-yedek-2026-12-17.json");
  });

  it("JSON olmayan, başka uygulamanın ya da yeni sürümün dosyasını reddeder", async () => {
    expect(parseBackup("{bozuk", TODAY)).toEqual({ ok: false, error: "Dosya JSON değil." });
    expect(parseBackup({ app: "baska" }, TODAY)).toMatchObject({ ok: false, error: "Bu dosya bir Finans yedeği değil." });
    const b = roundTrip(await exportBackup(db)) as { version: number };
    b.version = BACKUP_VERSION + 1;
    expect(parseBackup(b, TODAY)).toMatchObject({ ok: false, error: expect.stringContaining("daha yeni") });
  });

  it("şemaya uymayan kaydı yeriyle bildirir", async () => {
    await fill();
    const b = roundTrip(await exportBackup(db)) as { data: { expenses: { amount: unknown }[] } };
    b.data.expenses[0]!.amount = 12.5; // kuruş tam sayı olmalı
    expect(parseBackup(b, TODAY)).toEqual({ ok: false, error: "Yedekte geçersiz kayıt var (harcama #1)." });
  });

  it("kopuk bağları ve kural ihlallerini reddeder", async () => {
    await fill();
    const base = await exportBackup(db);
    const mutate = (f: (d: Backup["data"]) => void) => {
      const b = roundTrip(base) as Backup;
      f(b.data);
      return parseBackup(b, TODAY);
    };
    expect(mutate((d) => (d.expenses[0]!.categoryId = crypto.randomUUID()))).toMatchObject({ ok: false, error: expect.stringContaining("kategorisi") });
    expect(mutate((d) => d.pots.splice(0))).toMatchObject({ ok: false, error: expect.stringContaining("kumbara") });
    expect(mutate((d) => d.movements.splice(0))).toMatchObject({ ok: false });
    expect(mutate((d) => (d.categories = d.categories.filter((c) => c.id !== OTHER_CATEGORY_ID)))).toMatchObject({
      ok: false,
      error: expect.stringContaining("temel kayıtlar"),
    });
    expect(mutate((d) => d.expenses.push({ ...d.expenses[0]! }))).toMatchObject({ ok: false, error: expect.stringContaining("aynı kimlikle") });
    expect(
      mutate((d) => d.goldTrades.push({ id: crypto.randomUUID(), date: "2026-12-07", grams: -5, pricePerGram: TL(3_000), movementId: null })),
    ).toMatchObject({ ok: false, error: expect.stringContaining("fazla altın") });
    expect(mutate((d) => (d.potAllocations[1]!.amount = TL(500_000)))).toMatchObject({ ok: false, error: expect.stringContaining("tutarsız") });
  });

  it("geçersiz yedek mevcut veriye dokunmaz; geri yükleme her şeyi değiştirir", async () => {
    await fill();
    const before = await db.expenses.count();
    expect(parseBackup({ app: "finans", version: 1, exportedAt: "x", data: {} }, TODAY).ok).toBe(false);
    expect(await db.expenses.count()).toBe(before);

    const empty = await freshDb();
    const parsed = parseBackup(roundTrip(await exportBackup(empty)), TODAY);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) await restoreBackup(db, parsed.backup);
    expect(await db.expenses.count()).toBe(0);
    expect(await db.pots.count()).toBe(0);
    expect(await db.categories.count()).toBe(8);
  });

  it("düzenli ödemelerden önce alınmış yedek açılır; kategorisi olmayan ödeme reddedilir", async () => {
    await fill();
    const backup = roundTrip(await exportBackup(db)) as { data: Record<string, unknown[]> };
    const old = structuredClone(backup);
    delete old.data.recurring;
    const parsed = parseBackup(old, TODAY);
    expect(parsed).toMatchObject({ ok: true, counts: { recurring: 0 } });

    (backup.data.recurring![0] as { categoryId: string }).categoryId = crypto.randomUUID();
    expect(parseBackup(backup, TODAY)).toMatchObject({ ok: false, error: expect.stringContaining("düzenli ödeme") });
  });
});
