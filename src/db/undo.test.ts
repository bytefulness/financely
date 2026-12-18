import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { exportBackup } from "./backup";
import { FinansDB } from "./db";
import { createRepo, type Repo } from "./repo";
import { OTHER_CATEGORY_ID } from "./seed";
import { createUndo, UndoConflictError, type Undo } from "./undo";

const TODAY = "2026-12-17";
const TL = (n: number) => Math.round(n * 100);
let db: FinansDB;
let repo: Repo;
let undo: Undo;

beforeEach(async () => {
  db = new FinansDB(`undo-${crypto.randomUUID()}`);
  undo = createUndo(db);
  await db.open();
  repo = createRepo(db, { today: () => TODAY });
});
afterEach(() => db.delete());

/** Bütün veri (karşılaştırma için). */
const state = async () => (await exportBackup(db, new Date(0))).data;

describe("geri al", () => {
  it("ekleme, düzenleme ve silme eski haline döner", async () => {
    const before = await state();
    const added = await undo.track(() => repo.addExpense({ date: TODAY, amount: TL(100), categoryId: OTHER_CATEGORY_ID, installments: 3 }));
    expect(await db.expenses.count()).toBe(3);
    await undo.undo(added.token!);
    expect(await state()).toEqual(before);

    const e = await repo.addExpense({ date: TODAY, amount: TL(50), categoryId: OTHER_CATEGORY_ID, note: "Çay" });
    const snap = await state();
    const edited = await undo.track(() => repo.updateExpense(e.id, { amount: TL(75), note: undefined }));
    await undo.undo(edited.token!);
    expect(await state()).toEqual(snap);

    const removed = await undo.track(() => repo.deleteExpense(e.id));
    expect(await db.expenses.count()).toBe(0);
    await undo.undo(removed.token!);
    expect(await state()).toEqual(snap);
  });

  it("birden çok tabloya dokunan işlem (kumbaralı yatırma, kategori silme) bütün olarak geri alınır", async () => {
    await repo.setBalance({ date: "2026-12-01", balance: TL(10_000) });
    const pot = await repo.addPot({ name: "Tatil", kind: "saving", target: TL(5_000), style: "violet" });
    const cat = await repo.addCategory({ name: "Kahve", icon: "coffee" });
    await repo.addExpense({ date: TODAY, amount: TL(80), categoryId: cat.id });
    const before = await state();

    const dep = await undo.track(() => repo.deposit({ date: TODAY, amount: TL(2_000), potId: pot.id }));
    await undo.undo(dep.token!);
    const del = await undo.track(() => repo.deleteCategory(cat.id));
    expect((await db.expenses.toArray())[0]!.categoryId).toBe(OTHER_CATEGORY_ID);
    await undo.undo(del.token!);
    expect(await state()).toEqual(before);
  });

  it("kumbara silme (kayıtlar + hareketlerdeki bağ) geri alınır", async () => {
    await repo.setBalance({ date: "2026-12-01", balance: TL(10_000) });
    const pot = await repo.addPot({ name: "Tatil", kind: "saving", target: TL(5_000), style: "violet" });
    await repo.deposit({ date: TODAY, amount: TL(2_000), potId: pot.id });
    await repo.allocate({ potId: pot.id, date: TODAY, amount: TL(500) });
    const before = await state();
    const del = await undo.track(() => repo.deletePot(pot.id));
    expect(await db.pots.count()).toBe(0);
    await undo.undo(del.token!);
    expect(await state()).toEqual(before);
  });

  it("satır sonradan değiştiyse reddeder ve hiçbir şeye dokunmaz", async () => {
    const e = await repo.addExpense({ date: TODAY, amount: TL(50), categoryId: OTHER_CATEGORY_ID });
    const t = await undo.track(() => repo.updateExpense(e.id, { amount: TL(60) }));
    await repo.updateExpense(e.id, { amount: TL(70) });
    const snap = await state();
    await expect(undo.undo(t.token!)).rejects.toBeInstanceOf(UndoConflictError);
    expect(await state()).toEqual(snap);
  });

  it("başarısız işlem iz bırakmaz; değişiklik yoksa token yok; izlenmeyen yazmalar kaydedilmez", async () => {
    await expect(undo.track(() => repo.addExpense({ date: "2027-01-01", amount: 1, categoryId: OTHER_CATEGORY_ID }))).rejects.toMatchObject({ code: "futureDate" });
    expect((await undo.track(async () => 1)).token).toBeNull();
    const plain = await repo.addExpense({ date: TODAY, amount: TL(5), categoryId: OTHER_CATEGORY_ID });
    const t = await undo.track(() => repo.addExpense({ date: TODAY, amount: TL(6), categoryId: OTHER_CATEGORY_ID }));
    expect(t.token!.changes).toHaveLength(1);
    await undo.undo(t.token!);
    expect((await db.expenses.toArray()).map((x) => x.id)).toEqual([plain.id]);
  });
});
