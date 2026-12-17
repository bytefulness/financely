import { useState } from "react";
import { ZodError } from "zod";
import { RepoError, repo } from "../../db";
import { useCategories } from "../../db/queries";
import { formatTL, parseTL } from "../../domain/money";
import type { Recurring } from "../../domain/schemas";
import { CategoryIcon } from "../../ui/categoryIcons";
import { ErrorText, FieldLabel, PrimaryButton, Switch, cx } from "../../ui/primitives";
import { Sheet } from "../../ui/Sheet";
import { undoable } from "../../ui/undoable";

const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);

export function RecurringSheet({
  open,
  recurring,
  onClose,
  onDelete,
}: {
  open: boolean;
  recurring: Recurring | null;
  onClose: () => void;
  onDelete: (r: Recurring) => void;
}) {
  return (
    <Sheet open={open} onClose={onClose} title={recurring ? "Düzenli ödemeyi düzenle" : "Yeni düzenli ödeme"}>
      <RecurringForm key={recurring?.id ?? "new"} recurring={recurring} onDone={onClose} onDelete={onDelete} />
    </Sheet>
  );
}

function RecurringForm({ recurring, onDone, onDelete }: { recurring: Recurring | null; onDone: () => void; onDelete: (r: Recurring) => void }) {
  const categories = useCategories();
  const active = (categories ?? []).filter((c) => !c.archived);
  const [name, setName] = useState(recurring?.name ?? "");
  const [amount, setAmount] = useState(recurring ? formatTL(recurring.amount).slice(1) : "");
  const [categoryId, setCategoryId] = useState<string | null>(recurring?.categoryId ?? null);
  const [day, setDay] = useState(recurring?.day ?? 1);
  const [auto, setAuto] = useState(recurring?.auto ?? false);
  const [error, setError] = useState<string | null>(null);
  const selected = categoryId ?? active[0]?.id ?? null;

  async function save() {
    const trimmed = name.trim();
    if (!trimmed) return setError("Ad boş olamaz (ör. Kira, Netflix).");
    const k = parseTL(amount);
    if (k === null || k <= 0) return setError("Tutarı ₺20.000 ya da 20000 gibi yaz.");
    if (!selected) return setError("Bir kategori seç.");
    const input = { name: trimmed, amount: k, categoryId: selected, day, auto };
    try {
      await undoable(
        () => (recurring ? repo.updateRecurring(recurring.id, input) : repo.addRecurring(input)),
        recurring ? "Düzenli ödeme güncellendi" : "Düzenli ödeme eklendi",
        "success",
      );
      onDone();
    } catch (e) {
      setError(e instanceof RepoError ? e.message : e instanceof ZodError ? "Ad en fazla 32 karakter olabilir." : "Kaydedilemedi.");
    }
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <div className="grid grid-cols-[1fr_128px] gap-2.5">
        <div className="flex min-w-0 flex-col gap-1.5">
          <FieldLabel htmlFor="rec-name">Ad</FieldLabel>
          <input
            id="rec-name"
            value={name}
            maxLength={32}
            autoFocus={!recurring}
            placeholder="Kira, Netflix…"
            onChange={(e) => setName(e.target.value)}
            className="h-12 min-w-0 rounded-[16px] border border-line px-4 text-[16px] font-semibold outline-none focus:border-accent"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <FieldLabel htmlFor="rec-amount">Aylık tutar</FieldLabel>
          <span className="flex h-12 items-center gap-1 rounded-[16px] border border-line px-3 focus-within:border-accent">
            <span className="text-[16px] font-bold text-[#9A97AE]">₺</span>
            <input
              id="rec-amount"
              inputMode="decimal"
              placeholder="0"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="min-w-0 flex-1 bg-transparent text-[16px] font-semibold outline-none"
            />
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <FieldLabel htmlFor="rec-day">Ödeme günü</FieldLabel>
        <select
          id="rec-day"
          value={day}
          onChange={(e) => setDay(Number(e.target.value))}
          className="h-12 rounded-[16px] border border-line bg-surface px-3.5 text-[16px] font-semibold outline-none focus:border-accent"
        >
          {DAYS.map((d) => (
            <option key={d} value={d}>
              Her ayın {d}. günü
            </option>
          ))}
        </select>
        {day > 28 && <span className="text-label text-muted">Kısa aylarda ayın son günü.</span>}
      </div>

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
                "flex h-[58px] min-w-0 flex-col items-center justify-center gap-1 rounded-[16px] px-1",
                on ? "bg-accent text-white" : "bg-accent-soft text-accent-ink",
              )}
            >
              <CategoryIcon icon={c.icon} size={18} />
              <span className="w-full truncate text-center text-[11px] font-semibold">{c.name}</span>
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between gap-3">
        <span className="flex flex-col gap-0.5">
          <span className="text-body font-bold">Sormadan ekle</span>
          <span className="text-label leading-snug text-muted">
            {auto ? "Ödeme günü gelince harcama kendiliğinden eklenir." : "Ödeme günü gelince ana ekranda onayını bekler."}
          </span>
        </span>
        <Switch on={auto} onChange={setAuto} label="Sormadan ekle" />
      </div>

      <ErrorText>{error}</ErrorText>
      <PrimaryButton type="submit">Kaydet</PrimaryButton>
      {recurring && (
        <button type="button" onClick={() => onDelete(recurring)} className="-mt-1 h-11 text-[14px] font-bold text-accent-ink">
          Düzenli ödemeyi sil
        </button>
      )}
    </form>
  );
}
