import { useState } from "react";
import { ZodError } from "zod";
import { RepoError, repo } from "../../db";
import { useCategories, useExpensesBetween, useRecurringHistory } from "../../db/queries";
import { monthOf } from "../../domain/dates";
import { monthName, shortDate } from "../../domain/format";
import { fold } from "../../domain/search";
import { formatTL, parseTL } from "../../domain/money";
import { dueDate, firstMonth, nextMonth, skippedThisMonth } from "../../domain/recurring";
import type { Recurring } from "../../domain/schemas";
import { CategoryIcon } from "../../ui/categoryIcons";
import { ErrorText, FieldLabel, PrimaryButton, Switch, cx, flowTone } from "../../ui/primitives";
import { Sheet } from "../../ui/Sheet";
import { undoable } from "../../ui/undoable";
import { MoneyInput } from "../../ui/MoneyInput";
import { useMoney } from "../../ui/privacy";
import { useToday } from "../../ui/useToday";
import type { Preset } from "./parts";

const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);

/** Ayın günü: 7 sütunlu takvim ızgarası. Ok tuşlarıyla da gezilir. */
function DayPicker({ day, onChange }: { day: number; onChange: (d: number) => void }) {
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-label font-semibold text-muted">Her ayın kaçında?</legend>
      <div
        role="radiogroup"
        aria-label="Ödeme günü"
        className="grid grid-cols-7 gap-1.5"
        onKeyDown={(e) => {
          const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 7, ArrowUp: -7 }[e.key];
          if (!step) return;
          e.preventDefault();
          const next = Math.min(31, Math.max(1, day + step));
          onChange(next);
          (e.currentTarget.querySelector(`[data-day="${next}"]`) as HTMLElement | null)?.focus();
        }}
      >
        {DAYS.map((d) => {
          const on = d === day;
          return (
            <button
              key={d}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={`Ayın ${d}. günü`}
              tabIndex={on ? 0 : -1}
              data-day={d}
              onClick={() => onChange(d)}
              className={cx(
                "flex h-9 items-center justify-center rounded-[11px] text-[14px] font-bold",
                on ? "bg-accent text-white shadow-[0_4px_12px_rgba(108,76,245,0.35)]" : "bg-line-soft text-ink",
              )}
            >
              {d}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

/** Bu ödemeden eklenmiş son harcamalar. */
function History({ id }: { id: string }) {
  const rows = useRecurringHistory(id);
  const money = useMoney();
  const today = useToday();
  if (!rows || rows.length === 0) return null;
  const total = rows.reduce((s, e) => s + e.amount, 0);
  return (
    <section className="flex flex-col gap-1 rounded-[18px] border border-line px-3.5 pt-2.5 pb-1">
      <div className="flex items-baseline justify-between">
        <h3 className="text-[13px] font-bold">Geçmiş ödemeler</h3>
        <span className="text-label text-muted">
          {rows.length} kez · {money.tl(total)}
        </span>
      </div>
      <ul>
        {rows.slice(0, 6).map((e) => (
          <li key={e.id} className="flex h-9 items-center justify-between border-b border-line-soft text-[13px] last:border-0">
            <span className="text-muted">{shortDate(e.date, today)}</span>
            <span className={cx("font-semibold", flowTone(-e.amount))}>{money.hidden ? money.tl(e.amount) : money.tl(-e.amount)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function RecurringSheet({
  open,
  recurring,
  preset = null,
  onClose,
  onDelete,
}: {
  open: boolean;
  recurring: Recurring | null;
  preset?: Preset | null;
  onClose: () => void;
  onDelete: (r: Recurring) => void;
}) {
  return (
    <Sheet open={open} onClose={onClose} title={recurring ? "Düzenli ödemeyi düzenle" : "Yeni düzenli ödeme"}>
      <RecurringForm key={recurring?.id ?? `new:${preset?.name ?? ""}`} recurring={recurring} preset={preset} onDone={onClose} onDelete={onDelete} />
    </Sheet>
  );
}

function RecurringForm({
  recurring,
  preset,
  onDone,
  onDelete,
}: {
  recurring: Recurring | null;
  preset: Preset | null;
  onDone: () => void;
  onDelete: (r: Recurring) => void;
}) {
  const today = useToday();
  const money = useMoney();
  const categories = useCategories();
  const active = (categories ?? []).filter((c) => !c.archived);
  const [name, setName] = useState(recurring?.name ?? preset?.name ?? "");
  const [amount, setAmount] = useState(recurring ? formatTL(recurring.amount).slice(1) : "");
  const [categoryId, setCategoryId] = useState<string | null>(recurring?.categoryId ?? preset?.categoryId ?? null);
  const [day, setDay] = useState(recurring?.day ?? Number(today.slice(8)));
  const [auto, setAuto] = useState(recurring?.auto ?? false);
  const [card, setCard] = useState(recurring?.card ?? false);
  const [error, setError] = useState<string | null>(null);
  const selected = categoryId ?? active[0]?.id ?? null;

  // Bu ayın vadesi geçmişse ödeme gelecek aydan başlar; bu ayki ödeme istenirse yazılır.
  // Bu ay aynı tutarda ya da aynı adda bir harcama varsa (elle girilmiş olabilir) kapalı gelir.
  const month = monthOf(today);
  const startMonth = recurring ? recurring.startMonth : firstMonth(day, today);
  const skipped = skippedThisMonth(startMonth, day, today);
  const monthExpenses = useExpensesBetween(`${month}-01`, today);
  const k = parseTL(amount);
  const match = skipped
    ? (monthExpenses ?? []).find(
        // Başka bir düzenli ödemeden gelenler sayılmaz; yalnızca elle girilmiş olabilecekler.
        (e) => !e.recurringId && ((k !== null && e.amount === k) || (name.trim() !== "" && fold(e.title ?? e.note ?? "") === fold(name))),
      )
    : undefined;
  const [includePref, setIncludePref] = useState<boolean | null>(null);
  const includeThisMonth = skipped && (includePref ?? !match);

  async function save() {
    const trimmed = name.trim();
    if (!trimmed) return setError("Ad boş olamaz (ör. Kira, Netflix).");
    if (k === null || k <= 0) return setError("Tutarı ₺20.000 ya da 20000 gibi yaz.");
    if (!selected) return setError("Bir kategori seç.");
    const input = { name: trimmed, amount: k, categoryId: selected, day, auto, card };
    const opts = { includeThisMonth };
    const saved = recurring ? "Düzenli ödeme güncellendi" : "Düzenli ödeme eklendi";
    try {
      await undoable(
        () => (recurring ? repo.updateRecurring(recurring.id, input, opts) : repo.addRecurring(input, opts)),
        includeThisMonth ? `${saved} · ${monthName(month)} ödemesi harcamalara yazıldı` : saved,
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
            autoFocus={!recurring && !preset?.name}
            placeholder="Kira, Netflix…"
            onChange={(e) => setName(e.target.value)}
            className="h-12 min-w-0 rounded-[16px] border border-line px-4 text-[16px] font-semibold outline-none focus:border-accent"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <FieldLabel htmlFor="rec-amount">Aylık tutar</FieldLabel>
          <span className="flex h-12 items-center gap-1 rounded-[16px] border border-line px-3 focus-within:border-accent">
            <span className="text-[16px] font-bold text-[#9A97AE]">₺</span>
            <MoneyInput
              id="rec-amount"
              placeholder="0"
              autoFocus={!recurring && !!preset?.name}
              value={amount}
              onChange={setAmount}
              className="min-w-0 flex-1 bg-transparent text-[16px] font-semibold outline-none"
            />
          </span>
        </div>
      </div>

      <DayPicker day={day} onChange={setDay} />
      <p className="-mt-2 flex flex-wrap items-center gap-x-1.5 rounded-[14px] bg-accent-soft px-3.5 py-2.5 text-[13px] font-semibold text-accent-ink">
        {includeThisMonth ? (
          <>
            Bu ay: {shortDate(dueDate(month, day), today)} · sıradaki: {shortDate(dueDate(startMonth, day), today)}
          </>
        ) : (
          <>
            {recurring ? "Sıradaki ödeme" : "İlk ödeme"}: {shortDate(dueDate(recurring ? nextMonth(recurring) : startMonth, day), today)}
          </>
        )}
        {day > 28 && <span className="font-medium text-muted">· kısa aylarda ayın son günü</span>}
      </p>
      {skipped && (
        <div className="-mt-1 flex items-center justify-between gap-3 rounded-[16px] border border-line px-3.5 py-3">
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="text-body font-bold">Bu ayki ödeme de eklensin</span>
            <span className="text-label leading-snug text-muted">
              {includeThisMonth
                ? `${monthName(month)} ödemesi ${shortDate(dueDate(month, day), today)} tarihiyle harcamalara yazılır.`
                : `${monthName(month)} ödemesi yazılmaz; daha önce elle girdiysen kapalı bırak.`}
              {match && (
                <span className="mt-0.5 block font-semibold text-[#7A4B00]">
                  Bu ay {money.tl(match.amount)} tutarında “{match.title ?? match.note ?? "harcama"}” var; aynıysa kapalı bırak.
                </span>
              )}
            </span>
          </span>
          <Switch on={includeThisMonth} onChange={setIncludePref} label="Bu ayki ödeme de eklensin" />
        </div>
      )}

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

      <div className="flex items-center justify-between gap-3">
        <span className="flex flex-col gap-0.5">
          <span className="text-body font-bold">Kartla ödeniyor</span>
          <span className="text-label leading-snug text-muted">
            {card ? "Kart ekstresine yazılır (abonelik gibi)." : "Hesaptan ödenir (kira, kredi gibi); kart ekstresine girmez."}
          </span>
        </span>
        <Switch on={card} onChange={setCard} label="Kartla ödeniyor" />
      </div>

      <ErrorText>{error}</ErrorText>
      <PrimaryButton type="submit">Kaydet</PrimaryButton>
      {recurring && <History id={recurring.id} />}
      {recurring && (
        <button type="button" onClick={() => onDelete(recurring)} className="-mt-1 h-11 text-[14px] font-bold text-accent-ink">
          Düzenli ödemeyi sil
        </button>
      )}
    </form>
  );
}
