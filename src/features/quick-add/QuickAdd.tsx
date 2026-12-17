import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { ZodError } from "zod";
import { RepoError, repo } from "../../db";
import { useCategories, useExpensesBetween } from "../../db/queries";
import { firstDayOfMonth, lastDayOfMonth, monthOf } from "../../domain/dates";
import { budgetCrossing, monthlyBudget, totalOf } from "../../domain/expenses";
import type { Expense } from "../../domain/schemas";
import { amountValueFromKurus, amountValueToKurus, displayAmount } from "../../ui/amountInput";
import { CategoryIcon } from "../../ui/categoryIcons";
import { ConfirmSheet } from "../../ui/ConfirmSheet";
import { DateChip } from "../../ui/DateChip";
import { Keypad } from "../../ui/Keypad";
import { ErrorText, PrimaryButton, cx } from "../../ui/primitives";
import { Sheet } from "../../ui/Sheet";
import { toast } from "../../ui/Toast";
import { useToday } from "../../ui/useToday";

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
  const api = useMemo(() => ({ openNew, openEdit }), [openNew, openEdit]);

  return (
    <Ctx.Provider value={api}>
      {children}
      <Sheet open={state.open} onClose={close} title={state.editing ? "Harcamayı düzenle" : "Harcama ekle"}>
        <QuickAddForm key={state.key} editing={state.editing} onDone={close} />
      </Sheet>
    </Ctx.Provider>
  );
}

/** Izgara için kısa ad: ilk sözcük, sondaki çoğul eki atılmış ("Faturalar" → "Fatura"). */
function shortName(name: string): string {
  const first = name.split(/[\s&-]+/)[0] || name;
  return first.length >= 8 ? first.replace(/l[ae]r$/u, "") : first;
}

function QuickAddForm({ editing, onDone }: { editing: Expense | null; onDone: () => void }) {
  const today = useToday();
  const categories = useCategories();
  const active = useMemo(() => (categories ?? []).filter((c) => !c.archived), [categories]);

  const [amount, setAmount] = useState(editing ? amountValueFromKurus(editing.amount) : "0");
  const [categoryId, setCategoryId] = useState<string | null>(editing?.categoryId ?? null);
  const [date, setDate] = useState(editing?.date ?? today);
  const [note, setNote] = useState(editing?.note ?? "");
  const [noteOpen, setNoteOpen] = useState(Boolean(editing?.note));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const selected = categoryId ?? active[0]?.id ?? null;
  const kurus = amountValueToKurus(amount);
  const month = monthOf(date);
  const monthExpenses = useExpensesBetween(firstDayOfMonth(month), lastDayOfMonth(month));

  async function save() {
    if (!selected) return;
    if (kurus <= 0) {
      setError("Tutar sıfırdan büyük olmalı.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const input = { date, amount: kurus, categoryId: selected, note: note.trim() || undefined };
      // Kayıt ayın toplamını bütçe eşiğinin üstüne taşıyor mu? (düzenlemede eski tutar düşülür)
      const before = totalOf((monthExpenses ?? []).filter((e) => e.id !== editing?.id));
      const crossing = budgetCrossing(before, before + kurus, monthlyBudget(categories ?? []));
      if (editing) await repo.updateExpense(editing.id, input);
      else await repo.addExpense(input);
      const saved = editing ? "Harcama güncellendi" : "Harcama kaydedildi";
      if (crossing === "over") toast(`${saved} · aylık bütçe aşıldı`, "warn");
      else if (crossing === "near") toast(`${saved} · bütçenin %90'ı doldu`, "warn");
      else toast(saved, "success");
      onDone();
    } catch (e) {
      setError(e instanceof RepoError ? e.message : e instanceof ZodError ? "Girdiğin bilgileri kontrol et." : "Kaydedilemedi.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!editing) return;
    await repo.deleteExpense(editing.id);
    toast("Harcama silindi", "remove");
    onDone();
  }

  return (
    <>
      <output aria-live="polite" aria-label="Tutar" className="flex h-[54px] items-baseline justify-center gap-1.5">
        <span className="text-[24px] font-bold text-[#9A97AE]">₺</span>
        <span className="text-[46px] leading-none font-extrabold tracking-[-0.03em]">{displayAmount(amount)}</span>
      </output>

      <div role="radiogroup" aria-label="Kategori" className="grid grid-cols-4 gap-2">
        {active.map((c) => {
          const on = c.id === selected;
          return (
            <button
              key={c.id}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={c.name}
              title={c.name}
              onClick={() => setCategoryId(c.id)}
              className={cx(
                "flex h-[62px] min-w-0 flex-col items-center justify-center gap-[5px] rounded-[18px] px-1",
                on ? "bg-accent text-white" : "bg-accent-soft text-accent-ink",
              )}
            >
              <CategoryIcon icon={c.icon} />
              <span className="w-full truncate text-center text-[11px] font-semibold">{shortName(c.name)}</span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <DateChip value={date} onChange={setDate} label="Harcama tarihi" />
        {!noteOpen && (
          <button
            type="button"
            onClick={() => setNoteOpen(true)}
            className="h-9 rounded-full border border-line bg-surface px-3.5 text-[13px] font-semibold"
          >
            + Not
          </button>
        )}
      </div>
      {noteOpen && (
        <input
          aria-label="Not"
          placeholder="Not (isteğe bağlı)"
          maxLength={140}
          value={note}
          autoFocus={!editing}
          onChange={(e) => setNote(e.target.value)}
          className="h-11 rounded-[14px] border border-line px-3.5 text-body font-medium outline-none focus:border-accent"
        />
      )}

      <Keypad value={amount} onChange={setAmount} listen={!confirmDelete} />

      <ErrorText>{error}</ErrorText>
      <PrimaryButton onClick={save} disabled={busy || !selected}>
        Kaydet
      </PrimaryButton>
      {editing && (
        <button type="button" onClick={() => setConfirmDelete(true)} className="-mt-1 h-11 text-[14px] font-bold text-accent-ink">
          Harcamayı sil
        </button>
      )}

      <ConfirmSheet
        open={confirmDelete}
        title="Harcama silinsin mi?"
        confirmLabel="Sil"
        onConfirm={remove}
        onClose={() => setConfirmDelete(false)}
      >
        Bu işlem geri alınamaz.
      </ConfirmSheet>
    </>
  );
}

