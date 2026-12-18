import "fake-indexeddb/auto";
import Dexie from "dexie";
import { afterEach, describe, expect, it } from "vitest";
import { FinansDB } from "./db";

const names: string[] = [];
afterEach(async () => {
  await Promise.all(names.splice(0).map((n) => Dexie.delete(n)));
});

describe("veritabanı sürümleri", () => {
  it("3: düzenli ödemeden gelen harcamanın notu başlığa taşınır", async () => {
    const name = `migrate-${crypto.randomUUID()}`;
    names.push(name);
    // Sürüm 2 şeması (db.ts'teki ilk iki sürümün aynısı).
    const old = new Dexie(name);
    old.version(1).stores({ expenses: "id, date, categoryId, [categoryId+date]" });
    old.version(2).stores({ recurring: "id" });
    const base = { date: "2026-12-05", amount: 100, categoryId: crypto.randomUUID(), source: "manual" };
    const rec = crypto.randomUUID();
    const man = crypto.randomUUID();
    await old.table("expenses").bulkAdd([
      { ...base, id: rec, note: "Kira", recurringId: crypto.randomUUID() },
      { ...base, id: man, note: "Çay ve simit" },
    ]);
    old.close();

    const db = new FinansDB(name);
    await db.open();
    expect(await db.expenses.get(rec)).toMatchObject({ title: "Kira" });
    expect((await db.expenses.get(rec))!.note).toBeUndefined();
    expect(await db.expenses.get(man)).toMatchObject({ note: "Çay ve simit" });
    expect((await db.expenses.get(man))!.title).toBeUndefined();
    db.close();
  });
});
