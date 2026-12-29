import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ZodError } from "zod";
import { RepoError, repo, undoLog } from "../../db";
import { useCategories, useExpensesBetween } from "../../db/queries";
import { periodOf, periodRange } from "../../domain/cycle";
import { useCutoff } from "../../ui/cycle";
import { paymentOf, type Payment } from "../../domain/cash";
import { budgetCrossing, expenseTitle, monthlyBudget, totalOf } from "../../domain/expenses";
import { INSTALLMENT_OPTIONS, installmentSpan, installmentSpanLabel, planProgress, splitInstallments, type PlanProgress } from "../../domain/installments";
import { formatTL, parseTL } from "../../domain/money";
import { EXPENSE_NOTE_MAX, EXPENSE_TITLE_MAX, type Category, type Expense } from "../../domain/schemas";
import { CategoryIcon } from "../../ui/categoryIcons";
import { ConfirmSheet } from "../../ui/ConfirmSheet";
import { DateChip } from "../../ui/DateChip";
import { PlusIcon } from "../../ui/icons";
import { MoneyInput } from "../../ui/MoneyInput";
import { ErrorText, PrimaryButton, cx } from "../../ui/primitives";
import { Sheet } from "../../ui/Sheet";
import { undoable } from "../../ui/undoable";
import { useMoney } from "../../ui/privacy";
import { useToday } from "../../ui/useToday";
import { Receipt, type ReceiptData } from "./Receipt";

type QuickAddApi = { openNew: () => void; openEdit: (e: Expense) => void };
const Ctx = createContext<QuickAddApi | null>(null);

export function useQuickAdd(): QuickAddApi {
  const api = useContext(Ctx);
  if (!api) throw new Error("QuickAddProvider eksik");
  return api;
}

/** Hızlı ekle sheet'i ve onu açan bağlam. Aynı sheet düzenleme için de kullanılır. */
export function QuickAddProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ open: boolean; editing: Expense | null; key: number }>({ open: false, editing: null, key: 0 });
  const openNew = useCallback(() => setState((s) => ({ open: true, editing: null, key: s.key + 1 })), []);
  const openEdit = useCallback((e: Expense) => setState((s) => ({ open: true, editing: e, key: s.key + 1 })), []);
  const close = useCallback(() => setState((s) => ({ ...s, open: false })), []);
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  const closeReceipt = useCallback(() => setReceipt(null), []);
  const api = useMemo(() => ({ openNew, openEdit }), [openNew, openEdit]);

  return (
    <Ctx.Provider value={api}>
      {children}
      <Sheet
        open={state.open}
        onClose={close}
        title={state.editing ? (state.editing.installment ? "Taksitli harcamayı düzenle" : "Harcamayı düzenle") : "Harcama ekle"}
      >
        <QuickAddForm key={state.key} editing={state.editing} onDone={close} onReceipt={setReceipt} />
      </Sheet>
      {receipt && <Receipt key={receipt.id} data={receipt} onClose={closeReceipt} />}
    </Ctx.Provider>
  );
}

let receiptSeq = 0;

/** Son seçilen ödeme türü: yeni harcama bununla açılır (nakit harcamaya çalışan biri her seferinde seçmesin). */
const PAYMENT_KEY = "finans:payment";
function lastPayment(): Payment {
  try {
    return localStorage.getItem(PAYMENT_KEY) === "cash" ? "cash" : "card";
  } catch {
    return "card";
  }
}
function rememberPayment(p: Payment) {
  try {
    localStorage.setItem(PAYMENT_KEY, p);
  } catch {
    /* depolama kapalı olabilir */
  }
}

function QuickAddForm({
  editing,
  onDone,
  onReceipt,
}: {
  editing: Expense | null;
  onDone: () => void;
  /** Yeni harcamada bildirim yerine fiş basılır. */
  onReceipt: (r: ReceiptData) => void;
}) {
  const today = useToday();
  const categories = useCategories();
  const active = useMemo(() => (categories ?? []).filter((c) => !c.archived), [categories]);

  const plan = editing?.installment;
  // Taksitli satırda tutar planın toplamı, tarih ilk taksitin tarihidir.
  // Tutar, kutuda görünen biçimli metin ("2.450,5"); parseTL ile okunur.
  const [amount, setAmount] = useState(editing ? formatTL(plan ? plan.total : editing.amount).slice(1) : "");
  const [count, setCount] = useState<number>(plan?.count ?? 1);
  const [payment, setPaymentState] = useState<Payment>(() => (editing ? paymentOf(editing) : lastPayment()));
  const [countOpen, setCountOpen] = useState(false);
  const [categoryId, setCategoryId] = useState<string | null>(editing?.categoryId ?? null);
  const [date, setDate] = useState(editing?.date ?? today);
  const [title, setTitle] = useState(editing?.title ?? "");
  const [note, setNote] = useState(editing?.note ?? "");
  // Başlık/not kutusu kapalı başlar: klavye açıkken form tek bakışta sığsın. Düzenlemede
  // içi doluysa açık gelir.
  const [detailsOpen, setDetailsOpen] = useState(Boolean(editing?.title || editing?.note));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Taksitli düzenlemede planın bütün satırları: tarih ilk taksitten, durum (kaç taksit geçti) hepsinden.
  const [planRows, setPlanRows] = useState<Expense[] | null>(null);
  useEffect(() => {
    if (!editing?.installment) return;
    const fromLater = editing.installment.index !== 1;
    let live = true;
    void repo.getExpensePlan(editing.id).then((rows) => {
      if (!live || !rows[0]) return;
      setPlanRows(rows);
      if (fromLater) setDate(rows[0].date);
    });
    return () => {
      live = false;
    };
  }, [editing]);

  // Nakit taksitli olamaz: nakde geçince taksit kalkar.
  const setPayment = (p: Payment) => {
    setPaymentState(p);
    if (p === "cash") {
      setCount(1);
      setCountOpen(false);
    }
  };

  const selected = categoryId ?? active[0]?.id ?? null;
  const kurus = parseTL(amount) ?? 0;
  // Kesim günü yalnızca taksit tarihleri ve ekstre ayları için; bütçe takvim ayıyla.
  const cutoff = useCutoff();
  const range = periodRange(periodOf(date));
  // Bütçe eşiği bugüne kadar harcanana göre: dönemin ileri tarihli taksitleri henüz harcama değil.
  const monthExpenses = useExpensesBetween(range.from, range.to < today ? range.to : today);

  // Kayıtlı plan olduğu gibi duruyorsa onun durumu, tutar/sayı/tarih değiştiyse yeni planın ayları gösterilir.
  const unchangedPlan =
    plan && planRows && planRows[0] && count === plan.count && kurus === plan.total && date === planRows[0].date ? planRows : null;

  async function save() {
    if (!selected) return;
    if (kurus <= 0) {
      setError("Tutar sıfırdan büyük olmalı.");
      return;
    }
    if (kurus < count) {
      setError("Tutar bu kadar taksite bölünemeyecek kadar küçük.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const input = { date, amount: kurus, categoryId: selected, title: title.trim() || undefined, note: note.trim() || undefined, payment };
      // Kayıt ayın toplamını bütçe eşiğinin üstüne taşıyor mu? Bu aya yalnızca ilk taksit düşer;
      // düzenlemede eski satır (ya da planın bu aydaki taksiti) çıkarılır.
      const planId = editing?.installment?.planId;
      const before = totalOf((monthExpenses ?? []).filter((e) => e.id !== editing?.id && (!planId || e.installment?.planId !== planId)));
      const thisMonth = splitInstallments(kurus, count)[0]!;
      const crossing = budgetCrossing(before, before + thisMonth, monthlyBudget(categories ?? []));
      const full = { ...input, installments: count, cutoff };
      if (!editing) {
        // Yeni harcama: bildirim yerine fiş; "Geri al" fişin altında.
        const { token } = await undoLog.track(() => repo.addExpense(full));
        rememberPayment(payment);
        const cat = active.find((c) => c.id === selected);
        const parts = count > 1 ? splitInstallments(kurus, count) : null;
        onReceipt({
          id: ++receiptSeq,
          title: expenseTitle(input, cat?.name),
          category: input.title ? (cat?.name ?? null) : null,
          icon: cat?.icon ?? "tag",
          note: input.note,
          date,
          today,
          amount: kurus,
          installments: parts ? { count, first: parts[0]!, rest: parts[1]!, last: installmentSpan(date, count, cutoff).to } : null,
          payment,
          crossing,
          token,
        });
        onDone();
        return;
      }
      const saved = "Harcama güncellendi" + (count > 1 ? ` · ${count} taksit` : "");
      await undoable(
        () => repo.replaceExpense(editing.id, full),
        crossing === "over" ? `${saved} · aylık bütçe aşıldı` : crossing === "near" ? `${saved} · bütçenin %90'ı doldu` : saved,
        crossing ? "warn" : "success",
      );
      onDone();
    } catch (e) {
      setError(e instanceof RepoError ? e.message : e instanceof ZodError ? "Girdiğin bilgileri kontrol et." : "Kaydedilemedi.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!editing) return;
    const id = editing.id;
    onDone();
    await undoable(() => repo.deleteExpense(id), (n) => (n > 1 ? `Taksitli harcama silindi · ${n} taksit` : "Harcama silindi"), "remove");
  }

  return (
    <>
      <AmountField value={amount} onChange={setAmount} autoFocus={!editing} />
      {count > 1 &&
        (unchangedPlan ? (
          <PlanStatus progress={planProgress(unchangedPlan, today, cutoff)} />
        ) : (
          <InstallmentHint total={kurus} count={count} span={installmentSpanLabel(date, count, today, cutoff)} />
        ))}

      <CategoryStrip categories={active} selected={selected} onSelect={setCategoryId} />

      <div className="flex flex-wrap items-center gap-2">
        <DateChip value={date} onChange={setDate} label="Harcama tarihi" />
        <PaymentToggle value={payment} onChange={setPayment} />
        {payment === "card" && (
          <button
            type="button"
            onClick={() => setCountOpen((o) => !o)}
            aria-expanded={countOpen}
            className={cx(
              "h-9 rounded-full px-3.5 text-[13px] font-semibold",
              count > 1 ? "bg-ink text-white" : "border border-line bg-surface",
            )}
          >
            {count > 1 ? `${count} taksit` : "Taksit"}
          </button>
        )}
        {!detailsOpen && (
          <button
            type="button"
            onClick={() => setDetailsOpen(true)}
            aria-expanded={false}
            className="flex h-9 items-center gap-1.5 rounded-full border border-line bg-surface pr-3.5 pl-2.5 text-[13px] font-semibold"
          >
            <PlusIcon size={15} />
            Başlık, not
          </button>
        )}
      </div>
      {countOpen && (
        <div role="radiogroup" aria-label="Taksit sayısı" className="-mt-1 flex gap-1.5 overflow-x-auto [scrollbar-width:none]">
          {INSTALLMENT_OPTIONS.map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={count === n}
              onClick={() => {
                setCount(n);
                setCountOpen(false);
              }}
              className={cx(
                "h-9 flex-none rounded-full px-3 text-[13px] font-semibold",
                count === n ? "bg-accent text-white" : "bg-accent-soft text-accent-ink",
              )}
            >
              {n === 1 ? "Tek çekim" : n}
            </button>
          ))}
        </div>
      )}
      {detailsOpen && (
        <DetailsBox
          autoFocus={!editing?.title && !editing?.note}
          title={title}
          onTitle={setTitle}
          note={note}
          onNote={setNote}
          fallback={active.find((c) => c.id === selected)?.name ?? "Harcama"}
        />
      )}

      {/* Kaydet hep görünsün: sheet uzarsa ya da klavye açıkken altta yapışık kalır. */}
      <div className="sticky bottom-0 z-10 -mx-5 -mt-2 flex flex-col gap-2 bg-surface px-5 pt-2 pb-[max(12px,env(safe-area-inset-bottom))] shadow-[0_-14px_14px_-10px_var(--color-surface)]">
        <ErrorText>{error}</ErrorText>
        <PrimaryButton onClick={save} disabled={busy || !selected}>
          Kaydet
        </PrimaryButton>
      </div>
      {editing && (
        <button type="button" onClick={() => setConfirmDelete(true)} className="-mt-1 h-11 text-[14px] font-bold text-accent-ink">
          {plan ? `Taksitli harcamayı sil (${plan.count} taksit)` : "Harcamayı sil"}
        </button>
      )}

      <ConfirmSheet
        open={confirmDelete}
        title={plan ? "Taksitli harcama silinsin mi?" : "Harcama silinsin mi?"}
        confirmLabel="Sil"
        onConfirm={remove}
        onClose={() => setConfirmDelete(false)}
      >
        {plan ? `Planın ${plan.count} taksitinin tamamı silinir. ` : ""}Bu işlem geri alınamaz.
      </ConfirmSheet>
    </>
  );
}

/**
 * Büyük tutar kutusu; telefonun sayı klavyesini açar (inputMode decimal). Kutu yazılan
 * metin kadar geniştir, böylece ₺ işareti rakamlara yapışık ve ortada durur; uzun tutarda
 * yazı küçülür. Enter (Android'de "bitti") yalnızca klavyeyi kapatır, kaydetmez: kategori
 * seçilmeden yanlışlıkla kaydedilmesin.
 */
function AmountField({ value, onChange, autoFocus }: { value: string; onChange: (v: string) => void; autoFocus: boolean }) {
  const shown = value || "0";
  const size = shown.length > 11 ? "text-[32px]" : shown.length > 8 ? "text-[38px]" : "text-[46px]";
  return (
    <label className="flex h-[58px] cursor-text items-center justify-center gap-1.5">
      <span className="text-[24px] font-bold text-[#9A97AE]">₺</span>
      {/* Görünmez kopya kutunun genişliğini verir; kutu aynı hücrede üstüne biner. */}
      <span className="inline-grid min-w-0 max-w-[calc(100%-32px)]">
        <span aria-hidden="true" className={cx("invisible col-start-1 row-start-1 overflow-hidden pr-0.5 leading-none font-extrabold tracking-[-0.03em] whitespace-pre", size)}>
          {shown}
        </span>
        <MoneyInput
          aria-label="Tutar"
          // Kutunun kendi doğal genişliği olmasın; genişliği görünmez kopya verir.
          size={1}
          placeholder="0"
          maxLength={14}
          enterKeyHint="done"
          autoFocus={autoFocus}
          value={value}
          onChange={onChange}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              e.currentTarget.blur();
            }
          }}
          onFocus={(e) => e.currentTarget.select()}
          className={cx(
            "col-start-1 row-start-1 w-full min-w-0 bg-transparent p-0 leading-none font-extrabold tracking-[-0.03em] caret-accent outline-none placeholder:text-ink/25",
            size,
          )}
        />
      </span>
    </label>
  );
}

/**
 * Kategoriler tek satırda, yana kayan çipler. Kenarlar silikleşir (devamı olduğu belli olsun);
 * seçili çip açılışta görünür alana kaydırılır. Çipe basmak tutar kutusundan odağı almaz,
 * böylece klavye açık kalır.
 */
function CategoryStrip({
  categories,
  selected,
  onSelect,
}: {
  categories: Category[];
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const loaded = categories.length > 0;
  // Yalnızca kategoriler ilk geldiğinde: sonra kullanıcının kaydırdığı yerde kalır.
  useLayoutEffect(() => {
    const el = scroller.current;
    const chip = el?.querySelector<HTMLElement>('[aria-checked="true"]');
    if (!el || !chip) return;
    el.scrollLeft = chip.offsetLeft - (el.clientWidth - chip.offsetWidth) / 2;
  }, [loaded]);
  return (
    <div
      ref={scroller}
      role="radiogroup"
      aria-label="Kategori"
      className="-mx-5 flex snap-x gap-2 overflow-x-auto scroll-px-5 px-5 py-0.5 [scrollbar-width:none] [mask-image:linear-gradient(90deg,transparent,#000_18px,#000_calc(100%-18px),transparent)] [&::-webkit-scrollbar]:hidden"
    >
      {categories.map((c) => {
        const on = c.id === selected;
        return (
          <button
            key={c.id}
            type="button"
            role="radio"
            aria-checked={on}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onSelect(c.id)}
            className={cx(
              "flex h-11 flex-none snap-start items-center gap-2 rounded-full pr-4 pl-3 text-[14px] font-semibold whitespace-nowrap transition-colors",
              on ? "bg-accent text-white shadow-[0_6px_14px_rgba(90,40,220,.28)]" : "bg-accent-soft text-accent-ink",
            )}
          >
            <CategoryIcon icon={c.icon} size={18} />
            {c.name}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Başlık ve not tek kutuda: üstte tek satır başlık (boşsa listede kategori adı görünür),
 * altında çok satırlı not. İkisi de isteğe bağlı.
 */
function DetailsBox({
  autoFocus,
  title,
  onTitle,
  note,
  onNote,
  fallback,
}: {
  /** Çipten açıldıysa başlığa odaklan (klavye yazı klavyesine döner). */
  autoFocus: boolean;
  title: string;
  onTitle: (v: string) => void;
  note: string;
  onNote: (v: string) => void;
  fallback: string;
}) {
  const left = EXPENSE_NOTE_MAX - note.length;
  const box = useRef<HTMLDivElement>(null);
  const noteRef = useRef<HTMLTextAreaElement>(null);
  // Odaklanınca kutu, altta yapışık Kaydet'in arkasında kalmasın: klavye açılıp sheet
  // kalktıktan sonra görünür alana kaydır (scroll-margin Kaydet çubuğunun payı).
  const reveal = () => window.setTimeout(() => box.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }), 320);
  return (
    <div
      ref={box}
      onFocus={reveal}
      className="flex scroll-mt-4 scroll-mb-28 flex-col rounded-[18px] border border-line bg-surface focus-within:border-accent"
    >
      <input
        aria-label="Başlık"
        autoFocus={autoFocus}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            noteRef.current?.focus();
          }
        }}
        placeholder={`Başlık · boşsa “${fallback}”`}
        maxLength={EXPENSE_TITLE_MAX}
        value={title}
        enterKeyHint="next"
        autoCapitalize="sentences"
        onChange={(e) => onTitle(e.target.value)}
        className="h-12 min-w-0 rounded-t-[18px] bg-transparent px-4 text-[16px] font-bold outline-none placeholder:font-semibold placeholder:text-[#9A97AE]"
      />
      <div className="mx-4 h-px bg-line-soft" aria-hidden="true" />
      <textarea
        ref={noteRef}
        aria-label="Not"
        placeholder="Not ekle (isteğe bağlı)"
        maxLength={EXPENSE_NOTE_MAX}
        rows={2}
        value={note}
        autoCapitalize="sentences"
        onChange={(e) => onNote(e.target.value)}
        className="field-sizing-content max-h-40 min-h-[68px] resize-none rounded-b-[18px] bg-transparent px-4 py-3 text-[16px] leading-[1.45] font-medium outline-none placeholder:text-[#9A97AE]"
      />
      {left <= 60 && (
        <span className="-mt-1 px-4 pb-2 text-right text-label text-muted" aria-live="polite">
          {left} karakter kaldı
        </span>
      )}
    </div>
  );
}

/**
 * Kart / Nakit. Küçük iki parçalı çip; basınca tutar kutusundan odağı almaz (klavye açık kalır).
 * Nakit harcama cüzdandan düşer.
 */
function PaymentToggle({ value, onChange }: { value: Payment; onChange: (p: Payment) => void }) {
  return (
    <div role="radiogroup" aria-label="Ödeme" className="flex h-9 items-center rounded-full border border-line bg-surface p-[3px]">
      {(
        [
          ["card", "Kart"],
          ["cash", "Nakit"],
        ] as const
      ).map(([v, label]) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={value === v}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onChange(v)}
          className={cx(
            "h-full rounded-full px-3 text-[13px] font-semibold transition-colors",
            value === v ? "bg-ink text-white" : "text-muted",
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/** "3 taksit × ₺18.333,33 · Aralık → Şubat": ilk ve son taksitin ekstre dönemi. */
function InstallmentHint({ total, count, span }: { total: number; count: number; span: string }) {
  if (total < count) return null;
  const parts = splitInstallments(total, count);
  const first = parts[0]!;
  const rest = parts[1]!;
  return (
    <p className="-mt-2 text-center text-label font-semibold text-muted">
      {count} taksit × {formatTL(rest)}
      {first !== rest ? ` (ilki ${formatTL(first)})` : ""} · <span className="whitespace-nowrap">{span}</span>
    </p>
  );
}

/** Kayıtlı planın durumu: "1/3 ödendi · kalan ₺36.666,66 · Şubat'ta biter". */
function PlanStatus({ progress: p }: { progress: PlanProgress }) {
  const money = useMoney();
  return (
    <p className="-mt-2 text-center text-label font-semibold text-muted">
      {p.paid}/{p.count} ödendi
      {!p.done && <> · kalan {money.tl(p.remaining)}</>} · <span className="whitespace-nowrap">{p.endLabel}</span>
    </p>
  );
}
