import Dexie, { type Table } from "dexie";
import { localToday, monthOf, type Day } from "../domain/dates";
import { findOversell, transferAmount } from "../domain/gold";
import type { Kurus } from "../domain/money";
import { allocatedTotal, assertPots, planWithdrawal, potBalances, validateWithdrawalSplit, type PotDraw } from "../domain/pots";
import { accountFlows, estimateBalance, type Flow } from "../domain/returns";
import { installmentDates, splitInstallments } from "../domain/installments";
import { dueDate, firstMonth, nextMonth, pendingOccurrences, skippedThisMonth, type Occurrence } from "../domain/recurring";
import {
  BalanceSnapshot,
  Category,
  Expense,
  GoldPrice,
  GoldTrade,
  Movement,
  Pot,
  PotAllocation,
  Recurring,
  type Account,
} from "../domain/schemas";
import type { FinansDB } from "./db";
import { CASH_ACCOUNT_ID, GOLD_ACCOUNT_ID, OTHER_CATEGORY_ID, PROFIT_ACCOUNT_ID } from "./seed";

/**
 * Yazma fonksiyonları. Her biri:
 * 1. girdiyi Zod şemasıyla doğrular,
 * 2. birden fazla tabloya dokunuyorsa tek bir `rw` transaction içinde yazar,
 * 3. transaction bitmeden değişmez kuralları (kumbara toplamı ≤ bakiye, altında
 *    eldekinden fazla satış yok) kontrol eder; ihlalde hata fırlatır ve her şey geri alınır.
 */

export type RepoErrorCode =
  | "notFound"
  | "otherCategoryLocked"
  | "categoryArchived"
  | "wrongAccount"
  | "futureDate"
  | "needsPotSelection"
  | "invalidPotSplit"
  | "potArchived"
  | "goldOversell"
  | "linkedRecord"
  | "invalidOrder"
  | "invalidInstallment"
  | "installmentPlan"
  | "recurringOrder";

export class RepoError extends Error {
  constructor(
    readonly code: RepoErrorCode,
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "RepoError";
  }
}

export type WithdrawalPreview = {
  /** Kumbaralardan düşülmesi gereken tutar; 0 ise kumbaralara dokunulmaz. */
  shortfall: Kurus;
  potBalances: Map<string, Kurus>;
};

export type RepoOptions = {
  /** Bugünün günü. Testlerde sabitlenir. */
  today?: () => Day;
  /** Şu an (ms); harcamanın kayıt anı. Testlerde sabitlenir. */
  now?: () => number;
};

const uuid = () => crypto.randomUUID();

export function createRepo(db: FinansDB, { today = () => localToday(), now = () => Date.now() }: RepoOptions = {}) {
  // ───────────────────────── yardımcılar ─────────────────────────

  function assertNotFuture(date: Day) {
    if (date > today()) throw new RepoError("futureDate", "Gelecek tarihli kayıt girilemez.", { date });
  }

  // Üçüncü tip parametresi (ekleme tipi) tabloya göre değişir; burada yalnızca okunuyor.
  async function getOrThrow<T>(table: Table<T, string, any>, id: string, what: string): Promise<T> {
    const row = await table.get(id);
    if (!row) throw new RepoError("notFound", `${what} bulunamadı.`, { id });
    return row;
  }

  async function profitAccount(accountId: string): Promise<Account> {
    const acc = await getOrThrow(db.accounts, accountId, "Hesap");
    if (acc.kind !== "profitShare") throw new RepoError("wrongAccount", "Bu işlem yalnızca kâr payı hesabında yapılır.");
    return acc;
  }

  /**
   * Hesabın bugünkü (tahmini) bakiyesi. Hiç bakiye girişi yoksa hesap 0'dan
   * başlamış sayılır ve yalnızca akışlar toplanır.
   */
  async function accountBalanceToday(
    accountId: string,
    what: { extraFlow?: Flow; snapshot?: { date: Day; balance: Kurus } } = {},
  ): Promise<Kurus> {
    const t = today();
    const [stored, movements] = await Promise.all([
      db.snapshots.where("[accountId+date]").between([accountId, Dexie.minKey], [accountId, Dexie.maxKey]).toArray(),
      db.movements.toArray(),
    ]);
    const snaps: { date: Day; balance: Kurus }[] = what.snapshot ? [...stored.filter((x) => x.date !== what.snapshot!.date), what.snapshot] : stored;
    const flows = accountFlows(movements, accountId);
    if (what.extraFlow) flows.push(what.extraFlow);
    const est = estimateBalance(snaps, flows, t);
    if (est.status !== "empty") return est.balance;
    return flows.filter((f) => f.date <= t).reduce((s, f) => s + f.amount, 0);
  }

  async function accountAllocations(accountId: string): Promise<PotAllocation[]> {
    const potIds = await db.pots.where("accountId").equals(accountId).primaryKeys();
    if (potIds.length === 0) return [];
    return db.potAllocations.where("potId").anyOf(potIds).toArray();
  }

  async function checkPots(accountId: string) {
    const [balance, allocations] = await Promise.all([accountBalanceToday(accountId), accountAllocations(accountId)]);
    assertPots(balance, allocations);
  }

  async function checkGold() {
    const bad = findOversell(await db.goldTrades.toArray());
    if (bad) throw new RepoError("goldOversell", "Elde bulunandan fazla altın satılamaz.", { date: bad.date });
  }

  /** Çıkış yapılmadan önce: kumbaralardan ne kadar düşülmesi gerektiği. */
  async function computeShortfall(accountId: string, date: Day, amount: Kurus): Promise<WithdrawalPreview> {
    const [after, allocations] = await Promise.all([
      accountBalanceToday(accountId, { extraFlow: { date, amount: -amount } }),
      accountAllocations(accountId),
    ]);
    // Çıkıştan önceki "etkin" ayrılmamış bakiye; geçmiş tarihli çıkışta kaybolan getiri de hesaba katılır.
    const effectiveUnallocated = after + amount - allocatedTotal(allocations);
    return { shortfall: planWithdrawal(amount, effectiveUnallocated).shortfall, potBalances: potBalances(allocations) };
  }

  /** Kumbara düşümlerini doğrular ve eksi ayırmalar olarak yazar. */
  async function writePotDraws(
    accountId: string,
    date: Day,
    preview: WithdrawalPreview,
    draws: readonly PotDraw[],
    movementId: string | null,
  ) {
    const { shortfall, potBalances: balances } = preview;
    if (shortfall > 0 && draws.length === 0) {
      throw new RepoError("needsPotSelection", "Bu tutar için kumbaralardan düşülecek kısmı seçmen gerekiyor.", {
        shortfall,
      });
    }
    const error = validateWithdrawalSplit(shortfall, draws, balances);
    if (error) throw new RepoError("invalidPotSplit", error, { shortfall });

    for (const d of draws) {
      const pot = await getOrThrow(db.pots, d.potId, "Kumbara");
      if (pot.accountId !== accountId) throw new RepoError("wrongAccount", "Kumbara bu hesaba ait değil.");
      await db.potAllocations.add(
        PotAllocation.parse({ id: uuid(), date, potId: d.potId, amount: -d.amount, movementId }),
      );
    }
  }

  async function applyPotDraws(accountId: string, date: Day, amount: Kurus, draws: readonly PotDraw[], movementId: string) {
    await writePotDraws(accountId, date, await computeShortfall(accountId, date, amount), draws, movementId);
  }

  /** Yeni bakiye girişi kumbaraların toplamının altında kalıyorsa açığı. */
  async function computeBalanceShortfall(accountId: string, date: Day, balance: Kurus): Promise<WithdrawalPreview> {
    const [after, allocations] = await Promise.all([
      accountBalanceToday(accountId, { snapshot: { date, balance } }),
      accountAllocations(accountId),
    ]);
    return { shortfall: Math.max(0, allocatedTotal(allocations) - after), potBalances: potBalances(allocations) };
  }

  async function upsertGoldPrice(date: Day, pricePerGram: Kurus): Promise<GoldPrice> {
    const existing = await db.goldPrices.where("date").equals(date).first();
    const row = GoldPrice.parse({ id: existing?.id ?? uuid(), date, pricePerGram });
    await db.goldPrices.put(row);
    return row;
  }

  const moneyTables = [db.accounts, db.snapshots, db.movements, db.pots, db.potAllocations] as const;
  const goldTables = [db.goldTrades, db.goldPrices] as const;

  // ───────────────────────── kategoriler ─────────────────────────

  async function addCategory(input: { name: string; icon: string; monthlyBudget?: Kurus | null }): Promise<Category> {
    return db.transaction("rw", db.categories, async () => {
      const last = await db.categories.orderBy("order").last();
      const row = Category.parse({
        id: uuid(),
        name: input.name,
        icon: input.icon,
        monthlyBudget: input.monthlyBudget ?? null,
        order: (last?.order ?? -1) + 1,
        archived: false,
      });
      await db.categories.add(row);
      return row;
    });
  }

  async function updateCategory(id: string, patch: Partial<Pick<Category, "name" | "icon" | "monthlyBudget">>) {
    return db.transaction("rw", db.categories, async () => {
      const current = await getOrThrow(db.categories, id, "Kategori");
      if (current.archived) throw new RepoError("categoryArchived", "Silinmiş kategori düzenlenemez.");
      const row = Category.parse({ ...current, ...patch });
      await db.categories.put(row);
      return row;
    });
  }

  /** ids: etkin kategorilerin yeni sırası (hepsi, birer kez). */
  async function reorderCategories(ids: readonly string[]) {
    return db.transaction("rw", db.categories, async () => {
      const active = (await db.categories.toArray()).filter((c) => !c.archived);
      const activeIds = new Set(active.map((c) => c.id));
      if (ids.length !== activeIds.size || new Set(ids).size !== ids.length || !ids.every((id) => activeIds.has(id))) {
        throw new RepoError("invalidOrder", "Sıralama bütün kategorileri birer kez içermeli.");
      }
      await Promise.all(ids.map((id, order) => db.categories.update(id, { order })));
    });
  }

  /** Kategori arşivlenir, harcamaları "Diğer"e taşınır. "Diğer" silinemez. */
  async function deleteCategory(id: string): Promise<{ movedExpenses: number }> {
    if (id === OTHER_CATEGORY_ID) throw new RepoError("otherCategoryLocked", "“Diğer” kategorisi silinemez.");
    return db.transaction("rw", [db.categories, db.expenses, db.recurring], async () => {
      const current = await getOrThrow(db.categories, id, "Kategori");
      if (current.archived) return { movedExpenses: 0 };
      const movedExpenses = await db.expenses.where("categoryId").equals(id).modify({ categoryId: OTHER_CATEGORY_ID });
      await db.recurring.filter((r) => r.categoryId === id).modify({ categoryId: OTHER_CATEGORY_ID });
      await db.categories.update(id, { archived: true });
      return { movedExpenses };
    });
  }

  // ───────────────────────── harcamalar ─────────────────────────

  async function assertActiveCategory(categoryId: string) {
    const cat = await getOrThrow(db.categories, categoryId, "Kategori");
    if (cat.archived) throw new RepoError("categoryArchived", "Silinmiş kategoriye harcama eklenemez.");
  }

  type ExpenseInput = {
    date: Day;
    /** Taksitli alışverişte toplam tutar. */
    amount: Kurus;
    categoryId: string;
    title?: string;
    note?: string;
    source?: Expense["source"];
    /** Taksit sayısı; 1 ya da verilmezse tek çekim. */
    installments?: number;
    /** Harcama dönemi kesim günü; sonraki taksitler dönem başlarına yazılır. */
    cutoff?: number;
    /** Ödeme türü; verilmezse kart. Nakit cüzdandan düşer ve taksitli olamaz. */
    payment?: Expense["payment"];
  };

  /** Girdiyi satırlara çevirir: tek çekimde bir satır, taksitte her ay için bir satır. */
  function expenseRows(input: ExpenseInput, createdAt: number | undefined): Expense[] {
    const title = input.title?.trim() || undefined;
    const note = input.note?.trim() || undefined;
    const count = input.installments ?? 1;
    // Kart varsayılan: alan yalnızca nakitte yazılır (eski kayıtlarla aynı biçim).
    const payment = input.payment === "cash" ? ("cash" as const) : undefined;
    if (payment && count > 1) throw new RepoError("invalidInstallment", "Nakit harcama taksitli olamaz.");
    const base = { categoryId: input.categoryId, title, note, source: input.source, payment, createdAt };
    if (count <= 1) return [Expense.parse({ id: uuid(), date: input.date, amount: input.amount, ...base })];
    let parts: Kurus[];
    try {
      parts = splitInstallments(input.amount, count);
    } catch (e) {
      throw new RepoError("invalidInstallment", "Taksit sayısı ya da tutar geçersiz.", { reason: (e as Error).message });
    }
    const planId = uuid();
    const dates = installmentDates(input.date, count, input.cutoff);
    return parts.map((amount, i) =>
      Expense.parse({ id: uuid(), date: dates[i], amount, ...base, installment: { planId, index: i + 1, count, total: input.amount } }),
    );
  }

  /** Bir harcamanın ait olduğu bütün satırlar: taksitliyse planın tamamı, sıraya göre. */
  async function planOf(row: Expense): Promise<Expense[]> {
    if (!row.installment) return [row];
    const planId = row.installment.planId;
    const rows = await db.expenses.filter((e) => e.installment?.planId === planId).toArray();
    return rows.sort((a, b) => a.installment!.index - b.installment!.index);
  }

  async function addExpense(input: ExpenseInput): Promise<Expense> {
    const rows = expenseRows(input, now());
    // Yalnızca ilk taksit bugüne kadar olmalı; sonrakiler planın geleceğidir.
    assertNotFuture(rows[0]!.date);
    return db.transaction("rw", [db.categories, db.expenses], async () => {
      await assertActiveCategory(input.categoryId);
      await db.expenses.bulkAdd(rows);
      return rows[0]!;
    });
  }

  async function updateExpense(id: string, patch: Partial<Pick<Expense, "date" | "amount" | "categoryId" | "title" | "note" | "payment">>) {
    return db.transaction("rw", [db.categories, db.expenses], async () => {
      const current = await getOrThrow(db.expenses, id, "Harcama");
      if (current.installment) throw new RepoError("installmentPlan", "Taksitli harcama plan olarak düzenlenir.");
      const row = Expense.parse({ ...current, ...patch });
      assertNotFuture(row.date);
      if (row.categoryId !== current.categoryId) await assertActiveCategory(row.categoryId);
      await db.expenses.put(row);
      return row;
    });
  }

  /**
   * Harcamayı yeniden yazar; tek çekim ↔ taksit geçişi ve taksit sayısı değişimi dahil.
   * Taksitli satırda `input.date` planın ilk taksitinin tarihi, `amount` toplamdır.
   */
  async function replaceExpense(id: string, input: ExpenseInput): Promise<Expense> {
    // İlk satırın günü girilen gündür (sonraki taksitler planın geleceği).
    assertNotFuture(input.date);
    return db.transaction("rw", [db.categories, db.expenses], async () => {
      const current = await getOrThrow(db.expenses, id, "Harcama");
      if (input.categoryId !== current.categoryId) await assertActiveCategory(input.categoryId);
      const old = await planOf(current);
      // Düzenleme kayıt anını değiştirmez (liste sırası yerinde kalsın); eski kayıtta yoksa yine yok.
      const rows = expenseRows(input, old[0]?.createdAt ?? current.createdAt);
      await db.expenses.bulkDelete(old.map((r) => r.id));
      // Tek çekim kalırsa kimliği korunur.
      if (rows.length === 1 && !current.installment) rows[0] = { ...rows[0]!, id: current.id };
      await db.expenses.bulkAdd(rows);
      return rows[0]!;
    });
  }

  /** Taksitli satırın bütün planı (düzenleme ekranı için). */
  async function getExpensePlan(id: string): Promise<Expense[]> {
    return planOf(await getOrThrow(db.expenses, id, "Harcama"));
  }

  /** Siler; taksitli bir satır planın tamamını siler (toplam yarım kalmasın). Silinen satır sayısını döner. */
  async function deleteExpense(id: string): Promise<number> {
    return db.transaction("rw", db.expenses, async () => {
      const current = await db.expenses.get(id);
      if (!current) return 0;
      const rows = await planOf(current);
      await db.expenses.bulkDelete(rows.map((r) => r.id));
      return rows.length;
    });
  }

  // ───────────────────────── düzenli ödemeler ─────────────────────────

  type RecurringInput = Pick<Recurring, "name" | "amount" | "categoryId" | "day" | "auto"> & Partial<Pick<Recurring, "card">>;
  type RecurringOptions = {
    /**
     * Bu ayın vadesi geçmiş ve ödeme gelecek aydan başlıyorsa bu ayın ödemesini de vade
     * gününe harcama olarak yazar (elle girilmediyse kaçmasın).
     */
    includeThisMonth?: boolean;
  };

  /** Kartla ödenen düzenli ödemenin harcaması ekstreye yazılsın diye "card"; değilse alan yok (hesaptan). */
  const recurringPayment = (r: Pick<Recurring, "card">) => (r.card ? ("card" as const) : undefined);

  /** Atlanan bu ayı harcama olarak yazar; ödemeyi bu aydan başlamış sayar. Satırı yerinde değiştirir. */
  async function writeSkippedMonth(row: Recurring): Promise<Expense | null> {
    const month = monthOf(today());
    if (!skippedThisMonth(row.startMonth, row.day, today())) return null;
    const expense = Expense.parse({
      id: uuid(),
      date: dueDate(month, row.day),
      amount: row.amount,
      categoryId: row.categoryId,
      title: row.name,
      recurringId: row.id,
      payment: recurringPayment(row),
      createdAt: now(),
    });
    await db.expenses.add(expense);
    row.startMonth = month;
    if (!row.lastMonth) row.lastMonth = month;
    return expense;
  }

  /** İlk ay: bu ayın vadesi geçtiyse gelecek ay (geçmiş ödeme iki kez sayılmasın), `includeThisMonth` değilse. */
  async function addRecurring(input: RecurringInput, opts: RecurringOptions = {}): Promise<Recurring> {
    const row = Recurring.parse({
      id: uuid(),
      ...input,
      startMonth: firstMonth(input.day, today()),
      lastMonth: null,
      createdAt: Date.now(),
    });
    return db.transaction("rw", [db.categories, db.recurring, db.expenses], async () => {
      await assertActiveCategory(row.categoryId);
      if (opts.includeThisMonth) await writeSkippedMonth(row);
      await db.recurring.add(row);
      return row;
    });
  }

  /** Gün değişirse işlenmemiş aylar yeni güne göre beklemeye girer; işlenmişler aynı kalır. */
  async function updateRecurring(id: string, patch: Partial<RecurringInput>, opts: RecurringOptions = {}): Promise<Recurring> {
    return db.transaction("rw", [db.categories, db.recurring, db.expenses], async () => {
      const current = await getOrThrow(db.recurring, id, "Düzenli ödeme");
      const row = Recurring.parse({ ...current, ...patch });
      if (row.categoryId !== current.categoryId) await assertActiveCategory(row.categoryId);
      if (opts.includeThisMonth) await writeSkippedMonth(row);
      await db.recurring.put(row);
      return row;
    });
  }

  /** Ödeme silinir; daha önce eklenmiş harcamalar kalır. */
  async function deleteRecurring(id: string): Promise<void> {
    await db.recurring.delete(id);
  }

  /** Aylar sırayla işlenir: yalnızca sıradaki bekleyen ay eklenebilir ya da atlanabilir. */
  function assertNext(r: Recurring, month: string): Occurrence {
    const next = pendingOccurrences(r, today())[0];
    if (!next || next.month !== month) {
      throw new RepoError("recurringOrder", "Bu ay için ödeme beklemiyor.", { month, next: next?.month ?? nextMonth(r) });
    }
    return next;
  }

  /** Sıradaki bekleyen ayı harcama olarak ekler. Tutar o ay için değiştirilebilir (fatura). */
  async function confirmRecurring(id: string, month: string, amount?: Kurus): Promise<Expense> {
    return db.transaction("rw", [db.categories, db.expenses, db.recurring], async () => {
      const r = await getOrThrow(db.recurring, id, "Düzenli ödeme");
      const occ = assertNext(r, month);
      let categoryId = r.categoryId;
      const cat = await db.categories.get(categoryId);
      if (!cat || cat.archived) categoryId = OTHER_CATEGORY_ID;
      const row = Expense.parse({
        id: uuid(),
        date: occ.date,
        amount: amount ?? r.amount,
        categoryId,
        title: r.name,
        recurringId: r.id,
        payment: recurringPayment(r),
        createdAt: now(),
      });
      await db.expenses.add(row);
      await db.recurring.update(id, { lastMonth: month });
      return row;
    });
  }

  /** Sıradaki bekleyen ayı harcama eklemeden geçer. */
  async function skipRecurring(id: string, month: string): Promise<void> {
    await db.transaction("rw", db.recurring, async () => {
      const r = await getOrThrow(db.recurring, id, "Düzenli ödeme");
      assertNext(r, month);
      await db.recurring.update(id, { lastMonth: month });
    });
  }

  /** "Otomatik ekle" açık ödemelerin vadesi gelen bütün aylarını ekler. Eklenen harcamaları döner. */
  async function runAutoRecurring(): Promise<Expense[]> {
    return db.transaction("rw", [db.categories, db.expenses, db.recurring], async () => {
      const added: Expense[] = [];
      for (const r of await db.recurring.toArray()) {
        if (!r.auto) continue;
        for (const occ of pendingOccurrences(r, today())) added.push(await confirmRecurring(r.id, occ.month));
      }
      return added;
    });
  }

  // ───────────────────────── bakiye ve fiyat girişleri ─────────────────────────

  /**
   * Bakiye girişi. Aynı gün için ikinci giriş öncekinin yerine geçer.
   * Yeni bakiye kumbaraların toplamının altında kalıyorsa açık `potDraws` ile
   * kumbaralardan düşülür; verilmezse `needsPotSelection` (details.shortfall) fırlar.
   */
  async function setBalance(input: {
    accountId?: string;
    date: Day;
    balance: Kurus;
    potDraws?: readonly PotDraw[];
  }): Promise<BalanceSnapshot> {
    const accountId = input.accountId ?? PROFIT_ACCOUNT_ID;
    assertNotFuture(input.date);
    return db.transaction("rw", moneyTables, async () => {
      await profitAccount(accountId);
      const existing = await db.snapshots.where("[accountId+date]").equals([accountId, input.date]).first();
      const row = BalanceSnapshot.parse({ id: existing?.id ?? uuid(), accountId, date: input.date, balance: input.balance });
      const preview = await computeBalanceShortfall(accountId, row.date, row.balance);
      await writePotDraws(accountId, today(), preview, input.potDraws ?? [], null);
      await db.snapshots.put(row);
      await checkPots(accountId);
      return row;
    });
  }

  async function previewBalance(input: { accountId?: string; date: Day; balance: Kurus }): Promise<WithdrawalPreview> {
    const accountId = input.accountId ?? PROFIT_ACCOUNT_ID;
    return db.transaction("r", moneyTables, () => computeBalanceShortfall(accountId, input.date, input.balance));
  }

  async function deleteSnapshot(id: string) {
    return db.transaction("rw", moneyTables, async () => {
      const snap = await getOrThrow(db.snapshots, id, "Bakiye girişi");
      await db.snapshots.delete(id);
      if (snap.accountId !== CASH_ACCOUNT_ID) await checkPots(snap.accountId);
    });
  }

  /** Cüzdana dışarıdan nakit (elden gelen para, nakit maaş, hediye). Kâr payı hesabına dokunmaz. */
  async function addCash(input: { date: Day; amount: Kurus; note?: string }) {
    const movement = Movement.parse({
      type: "deposit",
      id: uuid(),
      date: input.date,
      accountId: CASH_ACCOUNT_ID,
      amount: input.amount,
      potId: null,
      note: input.note?.trim() || undefined,
    });
    assertNotFuture(movement.date);
    await db.movements.add(movement);
    return movement;
  }

  /**
   * Cüzdan sayımı: o günün sonunda cüzdandaki nakit. Kayıtlarla arasındaki fark (kaydedilmemiş
   * küçük harcamalar, hediye para) böylece düzelir. Aynı gün için ikinci sayım öncekinin yerine geçer.
   */
  async function countCash(input: { date: Day; balance: Kurus }): Promise<BalanceSnapshot> {
    assertNotFuture(input.date);
    return db.transaction("rw", db.snapshots, async () => {
      const existing = await db.snapshots.where("[accountId+date]").equals([CASH_ACCOUNT_ID, input.date]).first();
      const row = BalanceSnapshot.parse({ id: existing?.id ?? uuid(), accountId: CASH_ACCOUNT_ID, date: input.date, balance: input.balance });
      await db.snapshots.put(row);
      return row;
    });
  }

  /** Gram altın fiyatı. Aynı gün için ikinci giriş öncekinin yerine geçer. */
  async function setGoldPrice(input: { date: Day; pricePerGram: Kurus }): Promise<GoldPrice> {
    assertNotFuture(input.date);
    return db.transaction("rw", db.goldPrices, () => upsertGoldPrice(input.date, input.pricePerGram));
  }

  async function deleteGoldPrice(id: string) {
    await db.goldPrices.delete(id);
  }

  // ───────────────────────── para hareketleri ─────────────────────────

  /**
   * Yatırma. Kumbara seçilirse aynı transaction'da tutar kumbaraya ayrılır. `fromCash` ise para
   * cüzdandan gelir: `deposit` yerine cüzdan → hesap `transfer` yazılır (net varlık değişmez).
   */
  async function deposit(input: { accountId?: string; date: Day; amount: Kurus; potId?: string | null; fromCash?: boolean }) {
    const accountId = input.accountId ?? PROFIT_ACCOUNT_ID;
    const movement = Movement.parse(
      input.fromCash
        ? { type: "transfer", id: uuid(), date: input.date, fromAccountId: CASH_ACCOUNT_ID, toAccountId: accountId, amount: input.amount }
        : { type: "deposit", id: uuid(), date: input.date, accountId, amount: input.amount, potId: input.potId ?? null },
    );
    assertNotFuture(movement.date);

    return db.transaction("rw", moneyTables, async () => {
      await profitAccount(accountId);
      await db.movements.add(movement);
      if (input.potId) {
        const pot = await getOrThrow(db.pots, input.potId, "Kumbara");
        if (pot.archived) throw new RepoError("potArchived", "Arşivlenmiş kumbaraya para ayrılamaz.");
        if (pot.accountId !== accountId) throw new RepoError("wrongAccount", "Kumbara bu hesaba ait değil.");
        await db.potAllocations.add(
          PotAllocation.parse({ id: uuid(), date: movement.date, potId: pot.id, amount: movement.amount, movementId: movement.id }),
        );
      }
      await checkPots(accountId);
      return movement;
    });
  }

  /** Çekmeden önce arayüz bunu çağırır: kumbaralardan düşülecek tutar var mı? */
  async function previewWithdrawal(input: { accountId?: string; date: Day; amount: Kurus }): Promise<WithdrawalPreview> {
    const accountId = input.accountId ?? PROFIT_ACCOUNT_ID;
    return db.transaction("r", moneyTables, () => computeShortfall(accountId, input.date, input.amount));
  }

  /**
   * Çekme. Tutar ayrılmamış bakiyeye sığıyorsa kumbaralara dokunulmaz; sığmıyorsa
   * `potDraws` ile eksik kısmın hangi kumbaralardan düşüleceği verilmelidir,
   * yoksa `needsPotSelection` hatası (details.shortfall) fırlar.
   */
  async function withdraw(input: {
    accountId?: string;
    date: Day;
    amount: Kurus;
    potDraws?: readonly PotDraw[];
    /** Kullanıcı açıkça "bir kumbaradan" dediyse: tutarın tamamı o kumbaradan düşülür. */
    fromPotId?: string;
    /**
     * Para cüzdana geçer: `withdraw` yerine hesaptan cüzdana bir `transfer` yazılır. Net varlık
     * değişmez; nakit harcamalar cüzdandan düşer.
     */
    toCash?: boolean;
  }) {
    const accountId = input.accountId ?? PROFIT_ACCOUNT_ID;
    const draws = input.fromPotId ? [{ potId: input.fromPotId, amount: input.amount }] : (input.potDraws ?? []);
    const movement = Movement.parse(
      input.toCash
        ? { type: "transfer", id: uuid(), date: input.date, fromAccountId: accountId, toAccountId: CASH_ACCOUNT_ID, amount: input.amount }
        : { type: "withdraw", id: uuid(), date: input.date, accountId, amount: input.amount, potId: draws.length === 1 ? draws[0]!.potId : null },
    );
    assertNotFuture(movement.date);

    return db.transaction("rw", moneyTables, async () => {
      await profitAccount(accountId);
      if (input.fromPotId) {
        const pot = await getOrThrow(db.pots, input.fromPotId, "Kumbara");
        if (pot.accountId !== accountId) throw new RepoError("wrongAccount", "Kumbara bu hesaba ait değil.");
        const inPot = (await db.potAllocations.where("potId").equals(pot.id).toArray()).reduce((t, a) => t + a.amount, 0);
        if (movement.amount > inPot) throw new RepoError("invalidPotSplit", "Kumbaradan, içindekinden fazla düşülemez.");
        await db.potAllocations.add(
          PotAllocation.parse({ id: uuid(), date: movement.date, potId: pot.id, amount: -movement.amount, movementId: movement.id }),
        );
      } else {
        await applyPotDraws(accountId, movement.date, movement.amount, draws, movement.id);
      }
      await db.movements.add(movement);
      await checkPots(accountId);
      return movement;
    });
  }

  /**
   * Kâr payı hesabından altına aktarım: tek transaction'da bir `transfer` hareketi
   * (hesap için −tutar) ve ona bağlı bir altın alımı (+gram). Tutar = gram × fiyat.
   * Aktarım fiyatı o günün gram fiyatı olarak da kaydedilir; böylece net varlık
   * aktarım anında değişmez.
   */
  async function transferToGold(input: { date: Day; grams: number; pricePerGram: Kurus; potDraws?: readonly PotDraw[] }) {
    const amount = transferAmount(input.grams, input.pricePerGram);
    const movement = Movement.parse({
      type: "transfer",
      id: uuid(),
      date: input.date,
      fromAccountId: PROFIT_ACCOUNT_ID,
      toAccountId: GOLD_ACCOUNT_ID,
      amount,
      goldGrams: input.grams,
      pricePerGram: input.pricePerGram,
    });
    const trade = GoldTrade.parse({
      id: uuid(),
      date: input.date,
      grams: input.grams,
      pricePerGram: input.pricePerGram,
      movementId: movement.id,
    });
    assertNotFuture(movement.date);

    return db.transaction("rw", [...moneyTables, ...goldTables], async () => {
      await applyPotDraws(PROFIT_ACCOUNT_ID, movement.date, amount, input.potDraws ?? [], movement.id);
      await db.movements.add(movement);
      await db.goldTrades.add(trade);
      await upsertGoldPrice(movement.date, input.pricePerGram);
      await checkPots(PROFIT_ACCOUNT_ID);
      return { movement, trade };
    });
  }

  /** Ters yön: altın satılıp tutar kâr payı hesabına yatırılır. */
  async function transferFromGold(input: { date: Day; grams: number; pricePerGram: Kurus }) {
    const amount = transferAmount(input.grams, input.pricePerGram);
    const movement = Movement.parse({
      type: "transfer",
      id: uuid(),
      date: input.date,
      fromAccountId: GOLD_ACCOUNT_ID,
      toAccountId: PROFIT_ACCOUNT_ID,
      amount,
      goldGrams: input.grams,
      pricePerGram: input.pricePerGram,
    });
    const trade = GoldTrade.parse({
      id: uuid(),
      date: input.date,
      grams: -input.grams,
      pricePerGram: input.pricePerGram,
      movementId: movement.id,
    });
    assertNotFuture(movement.date);

    return db.transaction("rw", [...moneyTables, ...goldTables], async () => {
      await db.movements.add(movement);
      await db.goldTrades.add(trade);
      await upsertGoldPrice(movement.date, input.pricePerGram);
      await checkGold();
      return { movement, trade };
    });
  }

  /** Hareketi ve ona bağlı altın işlemlerini ve kumbara ayırmalarını birlikte siler. */
  async function deleteMovement(id: string) {
    return db.transaction("rw", [...moneyTables, ...goldTables], async () => {
      const m = await getOrThrow(db.movements, id, "Hareket");
      await db.goldTrades.where("movementId").equals(id).delete();
      await db.potAllocations.where("movementId").equals(id).delete();
      await db.movements.delete(id);
      await checkPots(PROFIT_ACCOUNT_ID);
      if (m.type === "transfer") await checkGold();
    });
  }

  // ───────────────────────── altın (aktarımsız) ─────────────────────────

  /** Aktarıma bağlı olmayan alım/satım (ör. nakitle altın). Satışta gram negatif. */
  async function addGoldTrade(input: { date: Day; grams: number; pricePerGram: Kurus }): Promise<GoldTrade> {
    const trade = GoldTrade.parse({ id: uuid(), ...input, movementId: null });
    assertNotFuture(trade.date);
    return db.transaction("rw", goldTables, async () => {
      await db.goldTrades.add(trade);
      await upsertGoldPrice(trade.date, trade.pricePerGram);
      await checkGold();
      return trade;
    });
  }

  async function deleteGoldTrade(id: string) {
    return db.transaction("rw", goldTables, async () => {
      const t = await getOrThrow(db.goldTrades, id, "Altın işlemi");
      if (t.movementId) throw new RepoError("linkedRecord", "Aktarıma bağlı altın işlemi, aktarımla birlikte silinir.");
      await db.goldTrades.delete(id);
      await checkGold();
    });
  }

  // ───────────────────────── kumbaralar ─────────────────────────

  async function addPot(input: Pick<Pot, "name" | "kind" | "target" | "style"> & { accountId?: string }): Promise<Pot> {
    const accountId = input.accountId ?? PROFIT_ACCOUNT_ID;
    const row = Pot.parse({ id: uuid(), ...input, accountId, archived: false, createdAt: Date.now() });
    return db.transaction("rw", [db.accounts, db.pots], async () => {
      await profitAccount(accountId);
      await db.pots.add(row);
      return row;
    });
  }

  async function updatePot(id: string, patch: Partial<Pick<Pot, "name" | "kind" | "target" | "style">>) {
    return db.transaction("rw", db.pots, async () => {
      const current = await getOrThrow(db.pots, id, "Kumbara");
      if (current.archived) throw new RepoError("potArchived", "Arşivlenmiş kumbara düzenlenemez.");
      const row = Pot.parse({ ...current, ...patch });
      await db.pots.put(row);
      return row;
    });
  }

  /** Kumbaraya ekleme (+) ya da kumbaradan çıkarma (−). Hesapta para hareketi olmaz. */
  async function allocate(input: { potId: string; date: Day; amount: Kurus }): Promise<PotAllocation> {
    const row = PotAllocation.parse({ id: uuid(), ...input, movementId: null });
    assertNotFuture(row.date);
    return db.transaction("rw", moneyTables, async () => {
      const pot = await getOrThrow(db.pots, row.potId, "Kumbara");
      if (pot.archived) throw new RepoError("potArchived", "Arşivlenmiş kumbaraya para ayrılamaz.");
      await db.potAllocations.add(row);
      await checkPots(pot.accountId);
      return row;
    });
  }

  /**
   * Elle yapılmış kumbara kaydını (ekle/çıkar) siler. Yatırma ya da çekime bağlı kayıt
   * o hareketle birlikte silinir (`deleteMovement`). Silince kumbara eksiye düşecekse ya da
   * kumbaralar bakiyeyi aşacaksa reddedilir.
   */
  async function deleteAllocation(id: string) {
    return db.transaction("rw", moneyTables, async () => {
      const a = await getOrThrow(db.potAllocations, id, "Kumbara kaydı");
      if (a.movementId) throw new RepoError("linkedRecord", "Bu kayıt bir hesap hareketine bağlı; hareketle birlikte silinir.");
      const pot = await getOrThrow(db.pots, a.potId, "Kumbara");
      await db.potAllocations.delete(id);
      await checkPots(pot.accountId);
    });
  }

  /**
   * Kumbarayı bütün kayıtlarıyla siler; içindeki tutar serbest bakiyeye döner (ayırmaların toplamı
   * kumbaranın tutarıdır, hepsi gidince toplam ayrılan o kadar azalır). Hesap hareketleri silinmez,
   * yalnızca kumbara bağları (`potId`) kalkar. Arşivdeki kumbara da silinebilir.
   */
  async function deletePot(id: string) {
    return db.transaction("rw", moneyTables, async () => {
      const pot = await getOrThrow(db.pots, id, "Kumbara");
      await db.potAllocations.where("potId").equals(id).delete();
      await db.movements
        .filter((m) => m.type !== "transfer" && m.potId === id)
        .modify((m) => {
          if (m.type !== "transfer") m.potId = null;
        });
      await db.pots.delete(id);
      await checkPots(pot.accountId);
    });
  }

  /** Arşivdeki kumbarayı boş olarak geri getirir. */
  async function unarchivePot(id: string) {
    return db.transaction("rw", db.pots, async () => {
      const pot = await getOrThrow(db.pots, id, "Kumbara");
      if (pot.archived) await db.pots.update(id, { archived: false });
    });
  }

  /** Kumbara arşivlenir; içindeki tutar ayrılmamış bakiyeye geri döner. */
  async function archivePot(id: string) {
    return db.transaction("rw", moneyTables, async () => {
      const pot = await getOrThrow(db.pots, id, "Kumbara");
      if (pot.archived) return;
      const allocations = await db.potAllocations.where("potId").equals(id).toArray();
      const balance = allocations.reduce((s, a) => s + a.amount, 0);
      if (balance !== 0) {
        await db.potAllocations.add(
          PotAllocation.parse({ id: uuid(), date: today(), potId: id, amount: -balance, movementId: null }),
        );
      }
      await db.pots.update(id, { archived: true });
      await checkPots(pot.accountId);
    });
  }

  return {
    addCategory,
    updateCategory,
    reorderCategories,
    deleteCategory,
    addExpense,
    updateExpense,
    replaceExpense,
    getExpensePlan,
    deleteExpense,
    addRecurring,
    updateRecurring,
    deleteRecurring,
    confirmRecurring,
    skipRecurring,
    runAutoRecurring,
    setBalance,
    previewBalance,
    deleteSnapshot,
    countCash,
    addCash,
    setGoldPrice,
    deleteGoldPrice,
    deposit,
    previewWithdrawal,
    withdraw,
    transferToGold,
    transferFromGold,
    deleteMovement,
    addGoldTrade,
    deleteGoldTrade,
    addPot,
    updatePot,
    allocate,
    archivePot,
    deleteAllocation,
    deletePot,
    unarchivePot,
  };
}

export type Repo = ReturnType<typeof createRepo>;
