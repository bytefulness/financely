import { useEffect, useMemo, useState } from "react";
import { useCategories, useExpensesUntil } from "../../db/queries";
import { monthLabel, shortDate } from "../../domain/format";
import { installmentLabel } from "../../domain/installments";
import { formatTL, parseTL } from "../../domain/money";
import { EMPTY_FILTER, filterExpenses, groupByMonth, isFilterActive, type DatePreset, type ExpenseFilter } from "../../domain/search";
import { CategoryIcon } from "../../ui/categoryIcons";
import { CloseIcon, SearchIcon } from "../../ui/icons";
import { useMoney } from "../../ui/privacy";
import { BackHeader, Card, ChoiceChip, EmptyNote, IconTile, cx, flowTone } from "../../ui/primitives";
import { useToday } from "../../ui/useToday";
import { useQuickAdd } from "../quick-add/QuickAdd";
import { MoneyInput } from "../../ui/MoneyInput";

export type SearchParams = { q?: string; k?: string; min?: number; max?: number; d?: DatePreset };

const DATE_LABELS: Record<DatePreset, string> = { all: "Tümü", "30d": "Son 30 gün", "3m": "Son 3 ay", year: "Bu yıl" };
/** Çok uzun listede ilk bu kadar satır çizilir; toplam yine hepsinden. */
const MAX_ROWS = 200;

function toFilter(p: SearchParams): ExpenseFilter {
  return { text: p.q ?? "", categoryIds: p.k ? p.k.split(",") : [], min: p.min ?? null, max: p.max ?? null, date: p.d ?? "all" };
}

function toParams(f: ExpenseFilter): SearchParams {
  const p: SearchParams = {};
  if (f.text) p.q = f.text;
  if (f.categoryIds.length) p.k = f.categoryIds.join(",");
  if (f.min !== null) p.min = f.min;
  if (f.max !== null) p.max = f.max;
  if (f.date !== "all") p.d = f.date;
  return p;
}

export function SearchPage({ params, onChange }: { params: SearchParams; onChange: (p: SearchParams) => void }) {
  const today = useToday();
  const money = useMoney();
  const { openEdit } = useQuickAdd();
  const categories = useCategories();
  const expenses = useExpensesUntil(today);
  const filter = toFilter(params);
  const set = (patch: Partial<ExpenseFilter>) => onChange(toParams({ ...filter, ...patch }));

  const catById = useMemo(() => new Map((categories ?? []).map((c) => [c.id, c])), [categories]);
  const active = (categories ?? []).filter((c) => !c.archived || filter.categoryIds.includes(c.id));
  const results = useMemo(
    () => filterExpenses(expenses ?? [], filter, (id) => catById.get(id)?.name ?? "", today),
    // filter adresten her çizimde yeniden kuruluyor; içeriği params'ta.
    [expenses, catById, today, params],
  );
  const total = results.reduce((s, e) => s + e.amount, 0);
  const groups = groupByMonth(results.slice(0, MAX_ROWS));
  const filtering = isFilterActive(filter);

  function toggleCategory(id: string) {
    const ids = filter.categoryIds.includes(id) ? filter.categoryIds.filter((x) => x !== id) : [...filter.categoryIds, id];
    set({ categoryIds: ids });
  }

  return (
    <div className="flex flex-col gap-4">
      <BackHeader title="Harcama ara" back="/harcamalar" />

      <label className="flex h-12 items-center gap-2.5 rounded-[18px] bg-surface px-4 shadow-soft focus-within:outline-2 focus-within:outline-accent">
        <SearchIcon size={18} className="flex-none text-muted" aria-hidden="true" />
        <input
          type="search"
          enterKeyHint="search"
          aria-label="Notta ya da kategoride ara"
          placeholder="Not ya da kategori (ör. kahve)"
          autoFocus={!filtering}
          value={filter.text}
          onChange={(e) => set({ text: e.target.value })}
          className="min-w-0 flex-1 bg-transparent text-[16px] font-semibold outline-none [&::-webkit-search-cancel-button]:hidden"
        />
        {filter.text && (
          <button type="button" onClick={() => set({ text: "" })} aria-label="Aramayı temizle" className="-mr-2 flex size-10 items-center justify-center text-muted">
            <CloseIcon size={16} />
          </button>
        )}
      </label>

      <div role="group" aria-label="Tarih" className="-mx-5 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none]">
        {(Object.keys(DATE_LABELS) as DatePreset[]).map((d) => (
          <ChoiceChip key={d} selected={filter.date === d} onClick={() => set({ date: d })} className="flex-none">
            {DATE_LABELS[d]}
          </ChoiceChip>
        ))}
      </div>

      <div role="group" aria-label="Kategoriler" className="-mx-5 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none]">
        {active.map((c) => (
          <ChoiceChip key={c.id} selected={filter.categoryIds.includes(c.id)} onClick={() => toggleCategory(c.id)} className="flex-none gap-1.5">
            <CategoryIcon icon={c.icon} size={15} />
            {c.name}
          </ChoiceChip>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <AmountInput id="min" label="En az" value={filter.min} onChange={(min) => set({ min })} />
        <AmountInput id="max" label="En çok" value={filter.max} onChange={(max) => set({ max })} />
      </div>

      <div className="flex min-h-11 items-center justify-between px-1" aria-live="polite">
        <span className="text-label font-semibold text-muted">
          {expenses === undefined ? "Yükleniyor…" : `${results.length} harcama · ${money.tl(total)}`}
        </span>
        {filtering && (
          <button type="button" onClick={() => onChange(toParams(EMPTY_FILTER))} className="flex min-h-11 items-center text-[13px] font-semibold text-accent-ink">
            Filtreleri temizle
          </button>
        )}
      </div>

      {expenses !== undefined && results.length === 0 ? (
        <Card className="p-5">
          <EmptyNote>{filtering ? "Eşleşen harcama yok. Filtreleri gevşetmeyi dene." : "Henüz harcama yok."}</EmptyNote>
        </Card>
      ) : (
        groups.map((g) => (
          <Card key={g.month} as="section" className="flex flex-col px-[18px] pt-3.5 pb-1.5" aria-label={monthLabel(g.month)}>
            <h2 className="flex items-baseline justify-between text-[15px] font-bold">
              {monthLabel(g.month)}
              <span className="text-label font-semibold text-muted">{money.tl(g.total)}</span>
            </h2>
            <ul>
              {g.items.map((e) => {
                const cat = catById.get(e.categoryId);
                const sub = [shortDate(e.date, today), e.installment && installmentLabel(e.installment), e.note].filter(Boolean).join(" · ");
                return (
                  <li key={e.id} className="border-b border-line-soft last:border-0">
                    <button type="button" onClick={() => openEdit(e)} className="flex min-h-[58px] w-full items-center gap-3 text-left">
                      <IconTile size={38}>
                        <CategoryIcon icon={cat?.icon ?? "tag"} />
                      </IconTile>
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="truncate text-body">{cat?.name ?? "Kategori"}</span>
                        <span className="truncate text-label text-muted">{sub}</span>
                      </span>
                      <span className={cx("text-body font-bold", flowTone(-e.amount))}>{money.hidden ? money.tl(e.amount) : money.tl(-e.amount)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </Card>
        ))
      )}
      {results.length > MAX_ROWS && (
        <p className="text-center text-label text-muted">İlk {MAX_ROWS} harcama gösteriliyor; daraltmak için filtre ekle.</p>
      )}
    </div>
  );
}

/**
 * Tutar sınırı. Yazılan metin yerelde tutulur; geçerli olduğunda (ya da boşaltılınca) filtreye
 * yazılır. Filtre dışarıdan değişirse ("temizle") metin ona uyar.
 */
function AmountInput({ id, label, value, onChange }: { id: string; label: string; value: number | null; onChange: (k: number | null) => void }) {
  const show = (k: number | null) => (k === null ? "" : formatTL(k).slice(1));
  const [text, setText] = useState(show(value));
  useEffect(() => {
    setText((t) => ((t.trim() ? parseTL(t) : null) === value ? t : show(value)));
  }, [value]);
  const invalid = text.trim() !== "" && parseTL(text) === null;
  return (
    <label
      htmlFor={`amount-${id}`}
      className={cx(
        "flex h-12 items-center gap-1.5 rounded-[16px] border bg-surface px-3.5 focus-within:border-accent",
        invalid ? "border-[#E5484D]" : "border-line",
      )}
    >
      <span className="text-label font-semibold text-muted">{label}</span>
      <span className="text-[15px] font-bold text-[#9A97AE]">₺</span>
      <MoneyInput
        id={`amount-${id}`}
        aria-invalid={invalid}
        value={text}
        onChange={(t) => {
          setText(t);
          if (!t.trim()) return onChange(null);
          const k = parseTL(t);
          if (k !== null && k >= 0) onChange(k);
        }}
        className="w-0 min-w-0 flex-1 bg-transparent text-[16px] font-semibold outline-none"
      />
    </label>
  );
}
