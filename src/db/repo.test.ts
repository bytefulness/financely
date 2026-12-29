import "fake-indexeddb/auto";
import { ZodError } from "zod";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { assetsView } from "../domain/assets";
import { goldPosition, goldValue, latestPrice } from "../domain/gold";
import { netWorth } from "../domain/portfolio";
import { PotInvariantError, potBalance } from "../domain/pots";
import { accountFlows, estimateBalance } from "../domain/returns";
import { FinansDB } from "./db";
import { RepoError, createRepo, type Repo } from "./repo";
import { CASH_ACCOUNT_ID, GOLD_ACCOUNT_ID, OTHER_CATEGORY_ID, PROFIT_ACCOUNT_ID } from "./seed";

const TODAY = "2026-12-17";
const TL = (n: number) => Math.round(n * 100);

let db: FinansDB;
let repo: Repo;

beforeEach(async () => {
  db = new FinansDB(`test-${crypto.randomUUID()}`);
  await db.open();
  repo = createRepo(db, { today: () => TODAY });
});

afterEach(async () => {
  await db.delete();
});

/** Tablo satır sayıları: "hiçbir şey yazılmadı" kontrolü için. */
async function counts() {
  const [movements, goldTrades, goldPrices, potAllocations, snapshots, expenses] = await Promise.all([
    db.movements.count(),
    db.goldTrades.count(),
    db.goldPrices.count(),
    db.potAllocations.count(),
    db.snapshots.count(),
    db.expenses.count(),
  ]);
  return { movements, goldTrades, goldPrices, potAllocations, snapshots, expenses };
}

async function profitBalance() {
  const [snaps, movements] = await Promise.all([db.snapshots.toArray(), db.movements.toArray()]);
  const est = estimateBalance(snaps, accountFlows(movements, PROFIT_ACCOUNT_ID), TODAY);
  if (est.status === "empty") throw new Error("bakiye yok");
  return est.balance;
}

async function currentNetWorth() {
  const [trades, prices] = await Promise.all([db.goldTrades.toArray(), db.goldPrices.toArray()]);
  const price = latestPrice(prices, TODAY)!.pricePerGram;
  return netWorth(await profitBalance(), goldValue(goldPosition(trades).grams, price)).total;
}

async function rejects<T>(p: Promise<T>, code: string) {
  await expect(p).rejects.toSatisfy((e: unknown) => e instanceof RepoError && e.code === code);
}

describe("seed", () => {
  it("ilk açılışta 8 varsayılan kategori ve üç hesap", async () => {
    const cats = await db.categories.orderBy("order").toArray();
    expect(cats.map((c) => c.name)).toEqual([
      "Market",
      "Yeme-içme",
      "Araç & ulaşım",
      "Faturalar",
      "Alışveriş",
      "Abonelikler",
      "Eğlence",
      "Diğer",
    ]);
    expect(cats.at(-1)!.id).toBe(OTHER_CATEGORY_ID);
    expect(cats.every((c) => c.monthlyBudget === null && !c.archived)).toBe(true);
    expect((await db.accounts.toArray()).map((a) => a.kind).sort()).toEqual(["cash", "gold", "profitShare"]);
  });

  it("yeniden açılışta tekrar eklemez", async () => {
    await repo.addCategory({ name: "Sağlık", icon: "tag" });
    db.close();
    const again = new FinansDB(db.name);
    await again.open();
    expect(await again.categories.count()).toBe(9);
    expect(await again.accounts.count()).toBe(3);
    again.close();
  });
});

describe("kategoriler", () => {
  it("yeni kategori sona eklenir", async () => {
    const c = await repo.addCategory({ name: "Sağlık", icon: "tag", monthlyBudget: TL(1_000) });
    expect(c.order).toBe(8);
  });

  it("sıralama bütün etkin kategorileri birer kez içermeli", async () => {
    const ids = (await db.categories.orderBy("order").primaryKeys()) as string[];
    await repo.reorderCategories([...ids].reverse());
    expect((await db.categories.orderBy("order").first())!.id).toBe(OTHER_CATEGORY_ID);
    await rejects(repo.reorderCategories(ids.slice(1)), "invalidOrder");
    await rejects(repo.reorderCategories([ids[0]!, ...ids.slice(0, -1)]), "invalidOrder");
  });

  it("silinen kategorinin harcamaları “Diğer”e geçer, eski ay raporları aynı toplamı verir", async () => {
    const market = (await db.categories.orderBy("order").first())!;
    await repo.addExpense({ date: "2026-11-03", amount: TL(842), categoryId: market.id });
    await repo.addExpense({ date: "2026-11-20", amount: TL(1_200), categoryId: market.id });
    await repo.addExpense({ date: "2026-12-02", amount: TL(310), categoryId: market.id });
    const monthTotal = async (m: string) =>
      (await db.expenses.where("date").between(`${m}-01`, `${m}-31`, true, true).toArray()).reduce((s, e) => s + e.amount, 0);
    const before = [await monthTotal("2026-11"), await monthTotal("2026-12")];

    expect(await repo.deleteCategory(market.id)).toEqual({ movedExpenses: 3 });

    expect([await monthTotal("2026-11"), await monthTotal("2026-12")]).toEqual(before);
    expect(await db.expenses.where("categoryId").equals(OTHER_CATEGORY_ID).count()).toBe(3);
    expect((await db.categories.get(market.id))!.archived).toBe(true);
    await rejects(repo.addExpense({ date: TODAY, amount: 100, categoryId: market.id }), "categoryArchived");
  });

  it("“Diğer” silinemez", async () => {
    await rejects(repo.deleteCategory(OTHER_CATEGORY_ID), "otherCategoryLocked");
  });
});

describe("harcamalar", () => {
  it("tutar kuruş tamsayı olarak saklanır; ondalıklı ya da sıfır tutar reddedilir", async () => {
    const e = await repo.addExpense({ date: TODAY, amount: TL(842.5), categoryId: OTHER_CATEGORY_ID });
    expect((await db.expenses.get(e.id))!.amount).toBe(84_250);
    await expect(repo.addExpense({ date: TODAY, amount: 842.5, categoryId: OTHER_CATEGORY_ID })).rejects.toBeInstanceOf(ZodError);
    await expect(repo.addExpense({ date: TODAY, amount: 0, categoryId: OTHER_CATEGORY_ID })).rejects.toBeInstanceOf(ZodError);
  });

  it("gelecek tarih ve olmayan kategori reddedilir", async () => {
    await rejects(repo.addExpense({ date: "2026-12-18", amount: 100, categoryId: OTHER_CATEGORY_ID }), "futureDate");
    await rejects(repo.addExpense({ date: TODAY, amount: 100, categoryId: crypto.randomUUID() }), "notFound");
  });

  it("boş başlık ve not saklanmaz, kaynak varsayılan manual", async () => {
    const e = await repo.addExpense({ date: TODAY, amount: 100, categoryId: OTHER_CATEGORY_ID, title: "  ", note: "   " });
    const stored = (await db.expenses.get(e.id))!;
    expect(stored.title).toBeUndefined();
    expect(stored.note).toBeUndefined();
    expect(stored.source).toBe("manual");
  });

  it("güncelleme ve silme", async () => {
    const e = await repo.addExpense({ date: TODAY, amount: 100, categoryId: OTHER_CATEGORY_ID });
    await repo.updateExpense(e.id, { amount: 250 });
    expect((await db.expenses.get(e.id))!.amount).toBe(250);
    await repo.deleteExpense(e.id);
    expect(await db.expenses.count()).toBe(0);
  });
});

describe("taksitli harcama", () => {
  const market = async () => (await db.categories.toArray()).find((c) => c.name === "Market")!.id;

  it("toplam taksitlere bölünür; ilk taksit bugün, sonrakiler ileriki ayların aynı günü", async () => {
    const first = await repo.addExpense({ date: TODAY, amount: TL(1000), categoryId: await market(), installments: 3 });
    const rows = (await db.expenses.toArray()).sort((a, b) => a.installment!.index - b.installment!.index);
    expect(rows.map((r) => [r.date, r.amount, r.installment!.index])).toEqual([
      [TODAY, 33_334, 1],
      ["2027-01-17", 33_333, 2],
      ["2027-02-17", 33_333, 3],
    ]);
    expect(new Set(rows.map((r) => r.installment!.planId)).size).toBe(1);
    expect(rows.every((r) => r.installment!.total === TL(1000) && r.installment!.count === 3)).toBe(true);
    expect(first.id).toBe(rows[0]!.id);
  });

  it("ilk taksit gelecekte olamaz", async () => {
    await expect(repo.addExpense({ date: "2026-12-18", amount: TL(100), categoryId: await market(), installments: 2 })).rejects.toMatchObject({
      code: "futureDate",
    });
    expect(await db.expenses.count()).toBe(0);
  });

  it("bir taksit silinince plan tamamen silinir; tek taksit tek başına düzenlenemez", async () => {
    await repo.addExpense({ date: TODAY, amount: TL(600), categoryId: await market(), installments: 6 });
    const any = (await db.expenses.toArray())[3]!;
    await expect(repo.updateExpense(any.id, { note: "x" })).rejects.toMatchObject({ code: "installmentPlan" });
    expect(await repo.deleteExpense(any.id)).toBe(6);
    expect(await db.expenses.count()).toBe(0);
  });

  it("plan yeniden yazılır: taksit sayısı değişir, tek çekime döner", async () => {
    const cat = await market();
    const first = await repo.addExpense({ date: "2026-11-10", amount: TL(1200), categoryId: cat, installments: 6 });
    const again = await repo.replaceExpense(first.id, { date: "2026-11-10", amount: TL(1200), categoryId: cat, installments: 3 });
    expect(await db.expenses.count()).toBe(3);
    expect((await repo.getExpensePlan(again.id)).map((r) => r.amount)).toEqual([TL(400), TL(400), TL(400)]);
    const single = await repo.replaceExpense(again.id, { date: "2026-11-10", amount: TL(1200), categoryId: cat, installments: 1 });
    expect(await db.expenses.count()).toBe(1);
    expect(single.installment).toBeUndefined();
    // Tek çekim → taksit
    const plan = await repo.replaceExpense(single.id, { date: "2026-11-10", amount: TL(900), categoryId: cat, installments: 3 });
    expect((await repo.getExpensePlan(plan.id)).length).toBe(3);
  });

  it("tek çekimde düzenleme kimliği korur", async () => {
    const cat = await market();
    const e = await repo.addExpense({ date: TODAY, amount: TL(50), categoryId: cat });
    const r = await repo.replaceExpense(e.id, { date: TODAY, amount: TL(70), categoryId: cat });
    expect(r.id).toBe(e.id);
    expect((await db.expenses.get(e.id))!.amount).toBe(TL(70));
  });

  it("kayıt anı yazılır, düzenlemede korunur; taksitlerin hepsi aynı anı taşır", async () => {
    let clock = 1_000;
    const r = createRepo(db, { today: () => TODAY, now: () => clock });
    const cat = await market();
    const e = await r.addExpense({ date: TODAY, amount: TL(50), categoryId: cat });
    expect(e.createdAt).toBe(1_000);
    clock = 2_000;
    const edited = await r.replaceExpense(e.id, { date: TODAY, amount: TL(70), categoryId: cat, installments: 3 });
    expect((await r.getExpensePlan(edited.id)).map((x) => x.createdAt)).toEqual([1_000, 1_000, 1_000]);
  });

  it("kayıt anı olmayan eski satır düzenlenince de anı olmaz (gün içi sırası değişmesin)", async () => {
    const cat = await market();
    await db.expenses.add({ id: "old", date: TODAY, amount: TL(10), categoryId: cat, source: "manual" });
    const r = await repo.replaceExpense("old", { date: TODAY, amount: TL(20), categoryId: cat });
    expect(r.createdAt).toBeUndefined();
  });
});

describe("bakiye ve fiyat girişleri", () => {
  it("aynı gün için ikinci giriş öncekinin yerine geçer", async () => {
    await repo.setBalance({ date: "2026-12-01", balance: TL(226_000) });
    await repo.setBalance({ date: "2026-12-01", balance: TL(226_150) });
    const snaps = await db.snapshots.toArray();
    expect(snaps).toHaveLength(1);
    expect(snaps[0]!.balance).toBe(TL(226_150));

    await repo.setGoldPrice({ date: TODAY, pricePerGram: TL(3_400) });
    await repo.setGoldPrice({ date: TODAY, pricePerGram: TL(3_450) });
    expect((await db.goldPrices.toArray()).map((p) => p.pricePerGram)).toEqual([TL(3_450)]);
  });

  it("altın hesabına bakiye girilemez", async () => {
    await rejects(repo.setBalance({ accountId: GOLD_ACCOUNT_ID, date: TODAY, balance: 1 }), "wrongAccount");
  });
});

describe("kâr payı → altın aktarımı", () => {
  beforeEach(async () => {
    await repo.setBalance({ date: "2026-12-01", balance: TL(226_150) });
    await repo.addGoldTrade({ date: "2026-11-01", grams: 10, pricePerGram: TL(3_000) });
    await repo.setGoldPrice({ date: "2026-12-10", pricePerGram: TL(3_400) });
  });

  it("net varlığı aktarım anında değiştirmez ve tek transaction'da iki kayıt üretir", async () => {
    const worthBefore = await currentNetWorth();
    const before = await counts();

    const { movement, trade } = await repo.transferToGold({ date: TODAY, grams: 2.5, pricePerGram: TL(3_400) });

    const after = await counts();
    expect(after.movements - before.movements).toBe(1);
    expect(after.goldTrades - before.goldTrades).toBe(1);
    expect(movement).toMatchObject({ type: "transfer", fromAccountId: PROFIT_ACCOUNT_ID, toAccountId: GOLD_ACCOUNT_ID, amount: TL(8_500) });
    expect(trade).toMatchObject({ grams: 2.5, movementId: movement.id });
    expect(await currentNetWorth()).toBe(worthBefore);
    expect(await profitBalance()).toBe(TL(226_150 - 8_500));
  });

  it("aktarım fiyatı o günün gram fiyatı olarak kaydedilir", async () => {
    await repo.transferToGold({ date: TODAY, grams: 1, pricePerGram: TL(3_500) });
    expect(latestPrice(await db.goldPrices.toArray(), TODAY)!.pricePerGram).toBe(TL(3_500));
  });

  it("ters yön: altın satılıp hesaba yatırılır, net varlık değişmez", async () => {
    const worthBefore = await currentNetWorth();
    await repo.transferFromGold({ date: TODAY, grams: 4, pricePerGram: TL(3_400) });
    expect(await currentNetWorth()).toBe(worthBefore);
    expect(goldPosition(await db.goldTrades.toArray()).grams).toBe(6);
  });

  it("eldekinden fazla altın satılamaz; hiçbir şey yazılmaz", async () => {
    const before = await counts();
    await rejects(repo.transferFromGold({ date: TODAY, grams: 11, pricePerGram: TL(3_400) }), "goldOversell");
    expect(await counts()).toEqual(before);
  });

  it("aktarım silinince bağlı altın alımı da silinir; sonraki satışı açıkta bırakacaksa reddedilir", async () => {
    const { movement } = await repo.transferToGold({ date: "2026-12-12", grams: 5, pricePerGram: TL(3_400) });
    await repo.transferFromGold({ date: TODAY, grams: 12, pricePerGram: TL(3_400) });
    await rejects(repo.deleteMovement(movement.id), "goldOversell");
    expect(await db.movements.get(movement.id)).toBeDefined();

    const t = (await db.goldTrades.where("movementId").equals(movement.id).first())!;
    await rejects(repo.deleteGoldTrade(t.id), "linkedRecord");
  });
});

describe("kumbaralar", () => {
  let tatil: string;
  let araba: string;

  beforeEach(async () => {
    await repo.setBalance({ date: "2026-12-10", balance: TL(50_000) });
    tatil = (await repo.addPot({ name: "Tatil", kind: "saving", target: TL(40_000), style: "violet" })).id;
    araba = (await repo.addPot({ name: "Araba", kind: "purchase", target: TL(300_000), style: "dark" })).id;
    await repo.allocate({ potId: tatil, date: "2026-12-11", amount: TL(12_000) });
    await repo.allocate({ potId: araba, date: "2026-12-11", amount: TL(25_000) });
    // ayrılmamış: 13.000
  });

  const pots = async () => {
    const all = await db.potAllocations.toArray();
    return { tatil: potBalance(all, tatil), araba: potBalance(all, araba) };
  };

  it("kumbaraları bakiyenin üstüne çıkaracak ayırma reddedilir; hiçbir şey yazılmaz", async () => {
    const before = await counts();
    await expect(repo.allocate({ potId: tatil, date: TODAY, amount: TL(13_000.01) })).rejects.toBeInstanceOf(PotInvariantError);
    expect(await counts()).toEqual(before);
    await repo.allocate({ potId: tatil, date: TODAY, amount: TL(13_000) });
  });

  it("elle yapılan kayıt silinir; kumbarayı eksiye düşürecek ya da harekete bağlı kayıt silinmez", async () => {
    const out = await repo.allocate({ potId: tatil, date: TODAY, amount: -TL(2_000) });
    const add = (await db.potAllocations.where("potId").equals(tatil).toArray()).find((a) => a.amount === TL(12_000))!;
    await expect(repo.deleteAllocation(add.id)).rejects.toBeInstanceOf(PotInvariantError);
    await repo.deleteAllocation(out.id);
    expect((await pots()).tatil).toBe(TL(12_000));
    await repo.deposit({ date: TODAY, amount: TL(1_000), potId: araba });
    const linked = (await db.potAllocations.toArray()).find((a) => a.movementId)!;
    await rejects(repo.deleteAllocation(linked.id), "linkedRecord");
  });

  it("kumbara silinir: kayıtları gider, tutarı serbest kalır, hesap hareketleri kalır", async () => {
    await repo.deposit({ date: TODAY, amount: TL(3_000), potId: tatil });
    await repo.withdraw({ date: TODAY, amount: TL(1_000), fromPotId: tatil });
    const movementsBefore = await db.movements.count();
    await repo.deletePot(tatil);
    expect(await db.pots.get(tatil)).toBeUndefined();
    expect(await db.potAllocations.where("potId").equals(tatil).count()).toBe(0);
    expect(await db.movements.count()).toBe(movementsBefore);
    expect((await db.movements.toArray()).every((m) => m.type === "transfer" || m.potId !== tatil)).toBe(true);
    expect((await pots()).araba).toBe(TL(25_000));
    // Serbest kalan tutar başka kumbaraya ayrılabilir: 50.000 + 3.000 − 1.000 − 25.000.
    await repo.allocate({ potId: araba, date: TODAY, amount: TL(27_000) });
  });

  it("arşivdeki kumbara da silinebilir", async () => {
    await repo.archivePot(tatil);
    await repo.deletePot(tatil);
    expect(await db.pots.get(tatil)).toBeUndefined();
    expect(await db.potAllocations.where("potId").equals(tatil).count()).toBe(0);
  });

  it("arşivdeki kumbara boş olarak geri gelir", async () => {
    await repo.archivePot(tatil);
    await repo.unarchivePot(tatil);
    expect((await db.pots.get(tatil))!.archived).toBe(false);
    expect((await pots()).tatil).toBe(0);
    await repo.allocate({ potId: tatil, date: TODAY, amount: TL(100) });
  });

  it("kumbarayı eksiye düşüren çıkarma reddedilir", async () => {
    await expect(repo.allocate({ potId: tatil, date: TODAY, amount: TL(-12_001) })).rejects.toBeInstanceOf(PotInvariantError);
  });

  it("bakiyeyi kumbaraların altına indiren giriş, kumbaralardan düşülecek kısmı sorar", async () => {
    expect((await repo.previewBalance({ date: TODAY, balance: TL(30_000) })).shortfall).toBe(TL(7_000));
    await rejects(repo.setBalance({ date: TODAY, balance: TL(30_000) }), "needsPotSelection");
    await rejects(repo.setBalance({ date: TODAY, balance: TL(30_000), potDraws: [{ potId: tatil, amount: TL(1_000) }] }), "invalidPotSplit");
    expect(await db.snapshots.count()).toBe(1);

    await repo.setBalance({ date: TODAY, balance: TL(30_000), potDraws: [{ potId: araba, amount: TL(7_000) }] });
    expect(await pots()).toEqual({ tatil: TL(12_000), araba: TL(18_000) });
    expect(await db.snapshots.count()).toBe(2);
  });

  it("kumbaralara yeten bakiye girişi kumbaralara dokunmaz", async () => {
    expect((await repo.previewBalance({ date: TODAY, balance: TL(37_000) })).shortfall).toBe(0);
    await repo.setBalance({ date: TODAY, balance: TL(37_000) });
    expect(await pots()).toEqual({ tatil: TL(12_000), araba: TL(25_000) });
  });

  it("kumbaralı yatırma aynı transaction'da kumbaraya ayırır", async () => {
    const m = await repo.deposit({ date: TODAY, amount: TL(5_000), potId: tatil });
    const alloc = (await db.potAllocations.where("movementId").equals(m.id).toArray())[0]!;
    expect(alloc).toMatchObject({ potId: tatil, amount: TL(5_000) });
    expect((await pots()).tatil).toBe(TL(17_000));
  });

  it("ayrılmamış bakiyeye sığan çekim kumbaralara dokunmaz", async () => {
    await repo.withdraw({ date: TODAY, amount: TL(13_000) });
    expect(await pots()).toEqual({ tatil: TL(12_000), araba: TL(25_000) });
  });

  it("sığmayan çekimde eksik kalan kısım sorulur, seçilen kumbaralardan düşülür", async () => {
    expect((await repo.previewWithdrawal({ date: TODAY, amount: TL(20_000) })).shortfall).toBe(TL(7_000));

    const before = await counts();
    await expect(repo.withdraw({ date: TODAY, amount: TL(20_000) })).rejects.toSatisfy(
      (e: unknown) => e instanceof RepoError && e.code === "needsPotSelection" && e.details?.shortfall === TL(7_000),
    );
    await rejects(
      repo.withdraw({ date: TODAY, amount: TL(20_000), potDraws: [{ potId: tatil, amount: TL(6_000) }] }),
      "invalidPotSplit",
    );
    expect(await counts()).toEqual(before);

    const m = await repo.withdraw({
      date: TODAY,
      amount: TL(20_000),
      potDraws: [
        { potId: tatil, amount: TL(2_000) },
        { potId: araba, amount: TL(5_000) },
      ],
    });
    expect(await pots()).toEqual({ tatil: TL(10_000), araba: TL(20_000) });
    expect(await db.potAllocations.where("movementId").equals(m.id).count()).toBe(2);
    expect(await profitBalance()).toBe(TL(30_000));
  });

  it("açıkça kumbaradan çekim: tutarın tamamı o kumbaradan düşülür", async () => {
    const m = await repo.withdraw({ date: TODAY, amount: TL(5_000), fromPotId: tatil });
    expect(m).toMatchObject({ type: "withdraw", potId: tatil });
    expect(await pots()).toEqual({ tatil: TL(7_000), araba: TL(25_000) });
    await rejects(repo.withdraw({ date: TODAY, amount: TL(7_001), fromPotId: tatil }), "invalidPotSplit");
  });

  it("çıkışlı aktarım da kumbara kuralına uyar", async () => {
    await repo.setGoldPrice({ date: TODAY, pricePerGram: TL(3_400) });
    await rejects(repo.transferToGold({ date: TODAY, grams: 5, pricePerGram: TL(3_400) }), "needsPotSelection");
    await repo.transferToGold({ date: TODAY, grams: 5, pricePerGram: TL(3_400), potDraws: [{ potId: tatil, amount: TL(4_000) }] });
    expect((await pots()).tatil).toBe(TL(8_000));
  });

  it("yatırma silinince bağlı ayırma da silinir; kuralı bozacaksa silme reddedilir", async () => {
    const m = await repo.deposit({ date: TODAY, amount: TL(5_000), potId: tatil });
    await repo.deleteMovement(m.id);
    expect((await pots()).tatil).toBe(TL(12_000));

    const big = await repo.deposit({ date: TODAY, amount: TL(10_000) });
    await repo.allocate({ potId: araba, date: TODAY, amount: TL(20_000) }); // ayrılmamış: 3.000
    await expect(repo.deleteMovement(big.id)).rejects.toBeInstanceOf(PotInvariantError);
    expect(await db.movements.get(big.id)).toBeDefined();
  });

  it("arşivlenen kumbaranın tutarı ayrılmamış bakiyeye döner", async () => {
    await repo.archivePot(tatil);
    expect((await pots()).tatil).toBe(0);
    expect((await db.pots.get(tatil))!.archived).toBe(true);
    await rejects(repo.allocate({ potId: tatil, date: TODAY, amount: 100 }), "potArchived");
    await rejects(repo.deposit({ date: TODAY, amount: 100, potId: tatil }), "potArchived");
  });
});

describe("düzenli ödemeler", () => {
  let now = TODAY;
  let r: Repo;
  beforeEach(() => {
    now = TODAY;
    r = createRepo(db, { today: () => now });
  });
  const category = async () => (await db.categories.orderBy("order").first())!.id;

  it("eklerken bu ayki ödeme de yazılabilir: vade gününe harcama, sıradaki ay gelecek ay", async () => {
    const cat = await category();
    const rent = await r.addRecurring({ name: "Kira", amount: TL(20_000), categoryId: cat, day: 5, auto: false }, { includeThisMonth: true });
    expect(rent).toMatchObject({ startMonth: "2026-12", lastMonth: "2026-12" });
    const rows = await db.expenses.filter((e) => e.recurringId === rent.id).toArray();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ date: "2026-12-05", amount: TL(20_000), title: "Kira", categoryId: cat });
    // Vadesi gelmemiş ödemede seçenek bir şey yazmaz.
    const later = await r.addRecurring({ name: "Fatura", amount: TL(900), categoryId: cat, day: 25, auto: false }, { includeThisMonth: true });
    expect(later).toMatchObject({ startMonth: "2026-12", lastMonth: null });
    expect(await db.expenses.count()).toBe(1);
  });

  it("önceden eklenmiş ödemede atlanan bu ay sonradan yazılır, bir kez", async () => {
    const cat = await category();
    const rent = await r.addRecurring({ name: "Kira", amount: TL(20_000), categoryId: cat, day: 5, auto: false });
    expect(rent.startMonth).toBe("2027-01");
    const updated = await r.updateRecurring(rent.id, { amount: TL(21_000) }, { includeThisMonth: true });
    expect(updated).toMatchObject({ startMonth: "2026-12", lastMonth: "2026-12", amount: TL(21_000) });
    await r.updateRecurring(rent.id, { name: "Ev kirası" }, { includeThisMonth: true });
    const rows = await db.expenses.filter((e) => e.recurringId === rent.id).toArray();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ date: "2026-12-05", amount: TL(21_000) });
    now = "2027-01-06";
    expect(await r.confirmRecurring(rent.id, "2027-01")).toMatchObject({ date: "2027-01-05", title: "Ev kirası" });
  });

  it("kartla ödenen düzenli ödemenin harcaması kart olarak yazılır; hesaptan ödenenin ödeme türü yok", async () => {
    const cat = await category();
    const netflix = await r.addRecurring({ name: "Netflix", amount: TL(200), categoryId: cat, day: 20, auto: false, card: true });
    const rent = await r.addRecurring({ name: "Kira", amount: TL(20_000), categoryId: cat, day: 20, auto: false });
    now = "2026-12-20";
    expect((await r.confirmRecurring(netflix.id, "2026-12")).payment).toBe("card");
    expect((await r.confirmRecurring(rent.id, "2026-12")).payment).toBeUndefined();
  });

  it("vadesi geçmiş ay gelecek aydan başlar; vadesi gelince beklemeye girer ve eklenir", async () => {
    const rent = await r.addRecurring({ name: "Kira", amount: TL(20_000), categoryId: await category(), day: 5, auto: false });
    expect(rent.startMonth).toBe("2027-01");
    await expect(r.confirmRecurring(rent.id, "2027-01")).rejects.toMatchObject({ code: "recurringOrder" });

    now = "2027-02-10";
    await expect(r.confirmRecurring(rent.id, "2027-02")).rejects.toMatchObject({ code: "recurringOrder" });
    const jan = await r.confirmRecurring(rent.id, "2027-01");
    expect(jan).toMatchObject({ date: "2027-01-05", amount: TL(20_000), title: "Kira", recurringId: rent.id });
    expect(jan.note).toBeUndefined();
    await r.skipRecurring(rent.id, "2027-02");
    expect((await db.recurring.get(rent.id))!.lastMonth).toBe("2027-02");
    expect(await db.expenses.where("date").between("2027-01-01", "2027-03-01").count()).toBe(1);
  });

  it("fatura tutarı o ay için değiştirilebilir", async () => {
    const bill = await r.addRecurring({ name: "Elektrik", amount: TL(800), categoryId: await category(), day: 20, auto: false });
    expect(bill.startMonth).toBe("2026-12");
    now = "2026-12-20";
    expect((await r.confirmRecurring(bill.id, "2026-12", TL(912.4))).amount).toBe(TL(912.4));
  });

  it("otomatik olanlar vadesi gelen bütün aylar için bir kez eklenir", async () => {
    const sub = await r.addRecurring({ name: "Müzik", amount: TL(60), categoryId: await category(), day: 31, auto: true });
    await r.addRecurring({ name: "Elle", amount: TL(10), categoryId: await category(), day: 1, auto: false });
    now = "2027-03-01";
    const added = await r.runAutoRecurring();
    expect(added.map((e) => e.date)).toEqual(["2026-12-31", "2027-01-31", "2027-02-28"]);
    expect(await r.runAutoRecurring()).toEqual([]);
    expect((await db.recurring.get(sub.id))!.lastMonth).toBe("2027-02");
  });

  it("kategori silinince ödeme Diğer'e geçer; silinen ödemenin harcamaları kalır", async () => {
    const cat = await category();
    const gym = await r.addRecurring({ name: "Spor", amount: TL(900), categoryId: cat, day: 17, auto: false });
    await r.confirmRecurring(gym.id, "2026-12");
    await r.deleteCategory(cat);
    expect((await db.recurring.get(gym.id))!.categoryId).toBe(OTHER_CATEGORY_ID);
    await r.deleteRecurring(gym.id);
    expect(await db.expenses.filter((e) => e.recurringId === gym.id).count()).toBe(1);
  });

  it("geçersiz girdi reddedilir", async () => {
    await expect(r.addRecurring({ name: "", amount: TL(1), categoryId: await category(), day: 1, auto: false })).rejects.toBeInstanceOf(ZodError);
    await expect(r.addRecurring({ name: "X", amount: TL(1), categoryId: await category(), day: 32, auto: false })).rejects.toBeInstanceOf(ZodError);
  });
});

describe("ayrılmamış bakiye", () => {
  it("tahmini bakiyede ekranda görünen ayrılmamış tutarın tamamı kumbaraya ayrılabilir", async () => {
    // Tahmini bugünkü bakiyesi tam liraya YUKARI yuvarlanan bir ikinci bakiye seç (eski hata tam bu durumdaydı).
    let second = 0;
    for (let k = 0; k < 500 && !second; k++) {
      const b = 10_123_457 + k * 37;
      const e = estimateBalance([{ date: "2026-11-01", balance: TL(100_000) }, { date: "2026-12-01", balance: b }], [], TODAY);
      if (e.status === "estimated" && e.balance % 100 >= 50) second = b;
    }
    expect(second).toBeGreaterThan(0);
    await repo.setBalance({ date: "2026-11-01", balance: TL(100_000) });
    await repo.setBalance({ date: "2026-12-01", balance: second });
    const pot = await repo.addPot({ name: "Tatil", kind: "saving", target: TL(500_000), style: "violet" });
    const ledger = {
      accounts: await db.accounts.toArray(),
      snapshots: await db.snapshots.toArray(),
      movements: await db.movements.toArray(),
      goldTrades: await db.goldTrades.toArray(),
      goldPrices: await db.goldPrices.toArray(),
      pots: await db.pots.toArray(),
      potAllocations: await db.potAllocations.toArray(),
    };
    const view = assetsView(ledger, PROFIT_ACCOUNT_ID, TODAY);
    expect(view.account.estimate.status).toBe("estimated");
    expect(view.unallocated % 100).toBe(0);
    await repo.allocate({ potId: pot.id, date: TODAY, amount: view.unallocated });
  });
});

describe("cüzdan (nakit)", () => {
  async function wallet() {
    const [snapshots, movements, goldTrades, goldPrices, pots, potAllocations, cashExpenses] = await Promise.all([
      db.snapshots.toArray(),
      db.movements.toArray(),
      db.goldTrades.toArray(),
      db.goldPrices.toArray(),
      db.pots.toArray(),
      db.potAllocations.toArray(),
      db.expenses.filter((e) => e.payment === "cash").toArray(),
    ]);
    return assetsView({ snapshots, movements, goldTrades, goldPrices, pots, potAllocations, cashExpenses }, PROFIT_ACCOUNT_ID, TODAY);
  }

  it("cüzdana çekim aktarımdır: hesap azalır, cüzdan artar, net varlık değişmez", async () => {
    await repo.setBalance({ date: "2026-12-01", balance: TL(10_000) });
    const before = (await wallet()).worth.total;
    const m = await repo.withdraw({ date: "2026-12-10", amount: TL(2_000), toCash: true });
    expect(m).toMatchObject({ type: "transfer", fromAccountId: PROFIT_ACCOUNT_ID, toAccountId: CASH_ACCOUNT_ID });
    const v = await wallet();
    expect(v.cash.balance).toBe(TL(2_000));
    expect(v.cash.monthIn).toBe(TL(2_000));
    expect(v.account.balance).toBeLessThan(TL(10_000));
    expect(v.worth.total).toBe(before);
  });

  it("dışarı çekim cüzdana girmez", async () => {
    await repo.setBalance({ date: "2026-12-01", balance: TL(10_000) });
    await repo.withdraw({ date: "2026-12-10", amount: TL(2_000) });
    expect((await wallet()).cash.balance).toBe(0);
  });

  it("nakit harcama cüzdandan düşer, kart harcaması düşmez", async () => {
    await repo.setBalance({ date: "2026-12-01", balance: TL(10_000) });
    await repo.withdraw({ date: "2026-12-02", amount: TL(1_000), toCash: true });
    const cat = (await db.categories.toCollection().first())!.id;
    const cash = await repo.addExpense({ date: "2026-12-05", amount: TL(150), categoryId: cat, payment: "cash" });
    await repo.addExpense({ date: "2026-12-05", amount: TL(400), categoryId: cat, payment: "card" });
    await repo.addExpense({ date: "2026-12-06", amount: TL(90), categoryId: cat });
    expect(cash.payment).toBe("cash");
    const v = await wallet();
    expect(v.cash.balance).toBe(TL(850));
    expect(v.cash.monthSpent).toBe(TL(150));
    // Kart, alan olmadan saklanır (eski kayıtlarla aynı).
    expect((await db.expenses.toArray()).filter((e) => e.payment === undefined)).toHaveLength(2);
  });

  it("nakit harcama taksitli olamaz", async () => {
    const cat = (await db.categories.toCollection().first())!.id;
    await rejects(repo.addExpense({ date: "2026-12-05", amount: TL(600), categoryId: cat, payment: "cash", installments: 3 }), "invalidInstallment");
    expect(await db.expenses.count()).toBe(0);
  });

  it("sayım bakiyeyi düzeltir; sonraki akışlar sayımın üstüne eklenir; aynı gün ikinci sayım yerine geçer", async () => {
    const cat = (await db.categories.toCollection().first())!.id;
    await repo.addExpense({ date: "2026-12-03", amount: TL(200), categoryId: cat, payment: "cash" });
    expect((await wallet()).cash.balance).toBe(-TL(200));
    // Eksi cüzdan net varlıktan düşülmez.
    expect((await wallet()).worth.cash).toBe(0);
    await repo.countCash({ date: "2026-12-04", balance: TL(500) });
    await repo.countCash({ date: "2026-12-04", balance: TL(650) });
    await repo.addExpense({ date: "2026-12-04", amount: TL(50), categoryId: cat, payment: "cash" });
    await repo.addExpense({ date: "2026-12-08", amount: TL(100), categoryId: cat, payment: "cash" });
    const v = await wallet();
    // 4 Aralık'taki harcama sayıma dahil (gün sonu kuralı); yalnızca 8'indeki düşer.
    expect(v.cash.balance).toBe(TL(550));
    expect(v.cash.lastCount?.balance).toBe(TL(650));
    expect(await db.snapshots.where("accountId").equals(CASH_ACCOUNT_ID).count()).toBe(1);
    await rejects(repo.countCash({ date: "2026-12-18", balance: TL(1) }), "futureDate");
  });

  it("elden gelen nakit cüzdana eklenir; hesaba dokunmaz, net varlık artar", async () => {
    await repo.setBalance({ date: "2026-12-01", balance: TL(10_000) });
    const before = await wallet();
    const m = await repo.addCash({ date: "2026-12-12", amount: TL(1_500), note: "  Hediye " });
    expect(m).toMatchObject({ type: "deposit", accountId: CASH_ACCOUNT_ID, note: "Hediye" });
    const v = await wallet();
    expect(v.cash.balance).toBe(TL(1_500));
    expect(v.cash.monthIn).toBe(TL(1_500));
    expect(v.account.balance).toBe(before.account.balance);
    expect(v.worth.total).toBe(before.worth.total + TL(1_500));
    expect(v.cash.entries[0]).toMatchObject({ kind: "add", note: "Hediye" });
    await rejects(repo.addCash({ date: "2026-12-18", amount: TL(1) }), "futureDate");
  });

  it("cüzdandan hesaba yatırma aktarımdır: cüzdan azalır, hesap artar, net varlık değişmez", async () => {
    await repo.setBalance({ date: "2026-12-01", balance: TL(10_000) });
    await repo.addCash({ date: "2026-12-02", amount: TL(3_000) });
    const pot = await repo.addPot({ name: "Tatil", kind: "saving", target: TL(50_000), style: "violet" });
    const before = (await wallet()).worth.total;
    const m = await repo.deposit({ date: "2026-12-10", amount: TL(2_000), fromCash: true, potId: pot.id });
    expect(m).toMatchObject({ type: "transfer", fromAccountId: CASH_ACCOUNT_ID, toAccountId: PROFIT_ACCOUNT_ID });
    const v = await wallet();
    expect(v.cash.balance).toBe(TL(1_000));
    expect(v.worth.total).toBe(before);
    expect(v.pots[0]!.balance).toBe(TL(2_000));
    expect(v.cash.entries.map((e) => e.kind)).toEqual(["toAccount", "add"]);
    // Silinince iki taraf ve kumbara birlikte döner.
    await repo.deleteMovement(m.id);
    const after = await wallet();
    expect(after.cash.balance).toBe(TL(3_000));
    expect(after.pots[0]!.balance).toBe(0);
  });

  it("cüzdana çekimin silinmesi cüzdandan da düşer", async () => {
    await repo.setBalance({ date: "2026-12-01", balance: TL(10_000) });
    const m = await repo.withdraw({ date: "2026-12-10", amount: TL(500), toCash: true });
    await repo.deleteMovement(m.id);
    expect((await wallet()).cash.balance).toBe(0);
  });
});
