import { Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useCategories, useExpensesBetween, useFirstExpenseDay, useRecurring } from "../../db/queries";
import { isCash } from "../../domain/cash";
import { monthlyTotal } from "../../domain/recurring";
import { CALENDAR, periodOf, periodRange } from "../../domain/cycle";
import { addDays, addMonths, type MonthKey } from "../../domain/dates";
import { periodForecast, upcomingPeriods } from "../../domain/upcoming";
import { budgetRatio, categoryTotals, dailyBuckets, monthlyBudget, monthlyBuckets, newestFirst, totalOf, weeklyBuckets } from "../../domain/expenses";
import { monthName, percentWithSuffix, relativeDay } from "../../domain/format";
import type { Category, Expense } from "../../domain/schemas";
import { CategoryIcon } from "../../ui/categoryIcons";
import { ChevronRightIcon, SearchIcon } from "../../ui/icons";
import { MonthPicker } from "../../ui/MonthPicker";
import { useMoney } from "../../ui/privacy";
import { Card, EmptyNote, IconTile, ProgressBar, Segmented } from "../../ui/primitives";
import { useToday } from "../../ui/useToday";
import { useCardSummary } from "../card/useCard";
import { useQuickAdd } from "../quick-add/QuickAdd";
import { ExpenseRow } from "./ExpenseRow";
import { SpendChart, type ChartView } from "./SpendChart";

const VIEW_KEY = "finans:chartView";
const MONTHS_SHOWN = 6;

/** Grafik görünümü bu cihazda hatırlanır. */
function useChartView() {
  const [view, setView] = useState<ChartView>(() => {
    try {
      const v = localStorage.getItem(VIEW_KEY);
      return v === "day" || v === "month" ? v : "week";
    } catch {
      return "week";
    }
  });
  const change = (v: ChartView) => {
    setView(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      // Gizli sekme vb.: yalnızca bu oturumda kalır.
    }
  };
  return [view, change] as const;
}

export function ExpensesPage({ month, onMonthChange }: { month: MonthKey; onMonthChange: (m: MonthKey) => void }) {
  const today = useToday();
  const money = useMoney();
  // Harcama takvim ayıyla (karar 28); kart ekstresi ayrı ekranda.
  const thisMonth = periodOf(today);
  const range = periodRange(month);
  const categories = useCategories();
  // Bu dönemde ileri tarihli taksitler henüz harcama değil: toplam, kategoriler, grafik ve liste
  // bugüne kadar; kalanlar "ödenecek"te ve Gelecek aylar'da.
  const spentTo = range.to < today ? range.to : today;
  const expenses = useExpensesBetween(range.from, spentTo);
  const firstDay = useFirstExpenseDay();
  const recurring = useRecurring();
  const future = useExpensesBetween(addDays(today, 1), periodRange(addMonths(thisMonth, 1)).to);
  const upcoming = recurring && future ? upcomingPeriods(recurring, future, today, CALENDAR, 2) : undefined;
  const nextPeriod = upcoming?.[1];

  const card = useCardSummary(today);
  const catById = useMemo(() => new Map((categories ?? []).map((c) => [c.id, c])), [categories]);
  const total = totalOf(expenses ?? []);
  // Nakit harcamaya çalışan için: bu dönemin ne kadarı nakit.
  const cashTotal = totalOf((expenses ?? []).filter(isCash));
  const budget = monthlyBudget(categories ?? []);
  const ratio = budgetRatio(total, budget);
  const [view, setView] = useChartView();
  const history = useExpensesBetween(periodRange(addMonths(month, -(MONTHS_SHOWN - 1))).from, spentTo);
  const buckets =
    view === "day"
      ? dailyBuckets(expenses ?? [], month, today)
      : view === "week"
        ? weeklyBuckets(expenses ?? [], month, today)
        : monthlyBuckets(history ?? [], month, today, CALENDAR, MONTHS_SHOWN);
  const isCurrent = month === thisMonth;
  // Bu dönemde: harcanan (bugüne kadar) + dönem bitmeden çıkacaklar.
  const forecast = isCurrent ? periodForecast(total, upcoming?.[0]) : null;

  const rows = useMemo(() => {
    const totals = categoryTotals(expenses ?? []);
    return [...totals.entries()]
      .map(([id, amount]) => ({ cat: catById.get(id), amount }))
      .filter((r): r is { cat: Category; amount: number } => Boolean(r.cat))
      .sort((a, b) => b.amount - a.amount);
  }, [expenses, catById]);
  const maxRow = rows[0]?.amount ?? 0;

  const earliest = firstDay ? periodOf(firstDay) : thisMonth;
  const from = earliest < addMonths(thisMonth, -11) ? earliest : addMonths(thisMonth, -11);

  return (
    <div className="flex flex-col gap-4">
      <header className="flex h-11 items-center justify-between">
        <h1 className="text-[26px] font-bold tracking-[-0.02em]">Harcamalar</h1>
        <div className="flex items-center gap-2">
          <Link
            to="/harcamalar/ara"
            aria-label="Harcama ara"
            className="flex size-11 items-center justify-center rounded-full bg-surface text-ink shadow-[0_2px_8px_rgba(23,18,58,0.06)]"
          >
            <SearchIcon size={18} />
          </Link>
          <MonthPicker value={month} onChange={onMonthChange} from={from} to={thisMonth} />
        </div>
      </header>

      <section className="card-dark flex flex-col gap-3.5 rounded-[26px] p-5" aria-label={`${monthName(month)} toplamı`}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <span className="text-label opacity-75">
              {isCurrent ? "Bu ay toplam" : `${monthName(month)} toplam`}
            </span>
            <span className="text-[32px] leading-none font-extrabold tracking-[-0.03em]">{money.tl(total)}</span>
            {forecast && (
              <span className="mt-1 text-label font-semibold opacity-80">
                <span className="whitespace-nowrap">Ay sonu ≈ {money.tl(forecast.total)}</span>{" "}
                <span className="whitespace-nowrap">· +{money.tl(forecast.pending)} ödenecek</span>
              </span>
            )}
          </div>
          <Link
            to="/harcamalar/rapor/$ay"
            params={{ ay: month }}
            className="glass flex h-11 flex-none items-center gap-1.5 rounded-full px-3 text-[12px] font-bold text-white"
          >
            Ay sonu raporu
            <ChevronRightIcon size={13} />
          </Link>
        </div>
        {budget !== null && ratio !== null ? (
          <>
            <ProgressBar ratio={ratio} tone="white" label="Bütçe kullanımı" />
            <div className="flex justify-between text-label opacity-80">
              <span>Bütçenin {money.mask(percentWithSuffix(ratio))}</span>
              <span>{money.tl(budget)}</span>
            </div>
          </>
        ) : (
          <Link to="/harcamalar/kategoriler" className="text-label font-semibold text-white/80 underline-offset-2 hover:underline">
            Bütçe belirlenmedi · kategorilerden ekle
          </Link>
        )}
        {cashTotal > 0 && (
          <div className="flex items-center justify-between border-t border-white/12 pt-3 text-label">
            <span className="opacity-80">
              Nakit {money.tl(cashTotal)} · Kart {money.tl(total - cashTotal)}
            </span>
            <span className="glass rounded-full px-2.5 py-1 text-[11px] font-bold">{money.pct(cashTotal / total, { digits: 0 })} nakit</span>
          </div>
        )}
      </section>

      <Card className="flex flex-col gap-3 p-4">
        <h2 className="sr-only">Harcama grafiği</h2>
        <Segmented
          label="Grafik görünümü"
          value={view}
          onChange={setView}
          options={[
            { value: "day", label: "Günlük" },
            { value: "week", label: "Haftalık" },
            { value: "month", label: "Aylık" },
          ]}
        />
        <SpendChart key={view} buckets={buckets} view={view} today={today} />
      </Card>

      <Card className="flex flex-col gap-3 px-[18px] py-4">
        <div className="flex items-center justify-between">
          <h2 className="text-[15px] font-bold">Kategoriler</h2>
          <Link to="/harcamalar/kategoriler" className="flex min-h-11 items-center text-[13px] font-semibold text-accent-ink">
            Düzenle
          </Link>
        </div>
        {rows.length === 0 ? (
          <EmptyNote>{expenses === undefined ? "Yükleniyor…" : "Bu ay henüz harcama yok. + ile ilk harcamanı ekle."}</EmptyNote>
        ) : (
          <ul className="flex flex-col gap-3">
            {rows.map(({ cat, amount }) => (
              <li key={cat.id} className="flex items-center gap-3">
                <IconTile size={38}>
                  <CategoryIcon icon={cat.icon} />
                </IconTile>
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-body">{cat.name}</span>
                    <span className="text-body font-bold">{money.tl(amount)}</span>
                  </div>
                  <ProgressBar ratio={maxRow ? amount / maxRow : 0} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Link to="/harcamalar/ekstre" search={{}} className="flex min-h-[60px] items-center gap-3 rounded-card bg-surface px-[18px] shadow-soft">
        <span className="flex min-w-0 flex-1 flex-col gap-px">
          <span className="text-[15px] font-bold">Kart ekstresi</span>
          <span className="truncate text-label text-muted">
            {card ? `${monthName(card.open.period)} ekstresi ${money.tl(card.open.total)} · ${monthName(card.closed.period)} ${money.tl(card.closed.total)}` : "Kesim ve son ödeme"}
          </span>
        </span>
        <ChevronRightIcon size={16} />
      </Link>

      <Link to="/harcamalar/duzenli" className="-mt-2 flex min-h-[60px] items-center gap-3 rounded-card bg-surface px-[18px] shadow-soft">
        <span className="flex min-w-0 flex-1 flex-col gap-px">
          <span className="text-[15px] font-bold">Düzenli ödemeler</span>
          <span className="truncate text-label text-muted">
            {recurring && recurring.length > 0
              ? `${recurring.length} ödeme · ayda ${money.tl(monthlyTotal(recurring))}`
              : "Kira, abonelik, fatura ekle"}
          </span>
        </span>
        <ChevronRightIcon size={16} />
      </Link>

      <Link to="/harcamalar/gelecek" className="-mt-2 flex min-h-[60px] items-center gap-3 rounded-card bg-surface px-[18px] shadow-soft">
        <span className="flex min-w-0 flex-1 flex-col gap-px">
          <span className="text-[15px] font-bold">Gelecek aylar</span>
          <span className="truncate text-label text-muted">
            {nextPeriod && nextPeriod.total > 0
              ? `${monthName(nextPeriod.period)}: ${money.tl(nextPeriod.total)} düzenli ve taksit`
              : "Düzenli ödemeler ve taksitler, ay ay"}
          </span>
        </span>
        <ChevronRightIcon size={16} />
      </Link>

      <ExpenseList expenses={expenses ?? []} catById={catById} />
    </div>
  );
}

/** Ayın işlemleri, güne göre gruplu. Dokununca düzenleme açılır. */
function ExpenseList({ expenses, catById }: { expenses: Expense[]; catById: Map<string, Category> }) {
  const today = useToday();
  const { openEdit } = useQuickAdd();
  if (expenses.length === 0) return null;

  const sorted = [...expenses].sort(newestFirst);
  const groups: { day: string; items: Expense[] }[] = [];
  for (const e of sorted) {
    const g = groups.at(-1);
    if (g && g.day === e.date) g.items.push(e);
    else groups.push({ day: e.date, items: [e] });
  }

  return (
    <Card className="flex flex-col px-[18px] pt-4 pb-2">
      <h2 className="text-[15px] font-bold">İşlemler</h2>
      {groups.map((g) => (
        <div key={g.day} className="flex flex-col">
          <h3 className="pt-3 pb-1 text-label font-bold text-muted">{relativeDay(g.day, today)}</h3>
          <ul>
            {g.items.map((e) => (
              <ExpenseRow key={e.id} expense={e} category={catById.get(e.categoryId)} onOpen={openEdit} />
            ))}
          </ul>
        </div>
      ))}
    </Card>
  );
}
