import { Link } from "@tanstack/react-router";
import { useMemo } from "react";
import { useCategories, useExpensesBetween, useFirstExpenseDay, useRecurring } from "../../db/queries";
import { periodRange } from "../../domain/cycle";
import { addMonths, daysBetween, type MonthKey } from "../../domain/dates";
import { newestFirst } from "../../domain/expenses";
import { monthLabel, relativeDay, shortDate } from "../../domain/format";
import { isCardCharge, statement, statementOf } from "../../domain/statement";
import { upcomingPeriods } from "../../domain/upcoming";
import type { Category, Expense } from "../../domain/schemas";
import { periodSpan, useCutoff, useDueDay } from "../../ui/cycle";
import { MonthPicker } from "../../ui/MonthPicker";
import { useMoney } from "../../ui/privacy";
import { BackHeader, Card, EmptyNote } from "../../ui/primitives";
import { useToday } from "../../ui/useToday";
import { ExpenseRow } from "../expenses/ExpenseRow";
import { useQuickAdd } from "../quick-add/QuickAdd";
import { UpcomingRow } from "../recurring/UpcomingPage";

/** Kart ekstresi: bir ekstre döneminin kart harcamaları; süren ekstrede kesime kadar gelecekler. */
export function StatementPage({ period, onPeriodChange }: { period: MonthKey | undefined; onPeriodChange: (p: MonthKey) => void }) {
  const today = useToday();
  const money = useMoney();
  const cutoff = useCutoff();
  const dueDay = useDueDay();
  const categories = useCategories();
  const recurring = useRecurring();
  const firstDay = useFirstExpenseDay();
  const { openEdit } = useQuickAdd();

  const current = statementOf(today, cutoff);
  const p = period && period <= current ? period : current;
  const isOpen = p === current;
  const range = periodRange(p, cutoff);
  const expenses = useExpensesBetween(range.from, range.to);
  const catById = useMemo(() => new Map((categories ?? []).map((c) => [c.id, c])), [categories]);

  const st = expenses ? statement(expenses, p, today, cutoff, dueDay) : null;
  const pending =
    isOpen && expenses && recurring
      ? upcomingPeriods(
          recurring.filter((r) => r.card),
          expenses.filter((e) => e.date > today && isCardCharge(e)),
          today,
          cutoff,
          1,
        )[0]!
      : null;

  const earliest = firstDay ? statementOf(firstDay, cutoff) : current;
  const from = earliest < addMonths(current, -11) ? earliest : addMonths(current, -11);
  const daysToDue = st?.due ? daysBetween(today, st.due) : null;

  return (
    <div className="flex flex-col gap-4">
      <BackHeader title="Kart ekstresi" back="/harcamalar" right={<MonthPicker value={p} onChange={onPeriodChange} from={from} to={current} />} />

      <section className="card-violet flex flex-col gap-2 rounded-[26px] p-5 text-white" aria-label={`${monthLabel(p)} ekstresi`}>
        <span className="text-label opacity-80">
          {isOpen ? "Süren ekstre" : "Ekstre"} · {monthLabel(p)}
          <span className="block text-[11px] opacity-90">{periodSpan(p, cutoff)}</span>
        </span>
        <span className="text-[32px] leading-none font-extrabold tracking-[-0.03em]">{money.tl(st?.total ?? 0)}</span>
        {isOpen && pending && pending.total > 0 && (
          <span className="text-label font-semibold opacity-85">
            <span className="whitespace-nowrap">Kesimde ≈ {money.tl((st?.total ?? 0) + pending.total)}</span>{" "}
            <span className="whitespace-nowrap">· +{money.tl(pending.total)} gelecek</span>
          </span>
        )}
        <div className="mt-1 flex flex-wrap gap-2 text-[12px] font-bold">
          <span className="glass rounded-full px-2.5 py-1">
            {isOpen ? "Kesim" : "Kesildi"} {shortDate(range.to)}
          </span>
          {st?.due ? (
            <span className="glass rounded-full px-2.5 py-1">
              Son ödeme {shortDate(st.due)}
              {daysToDue !== null && daysToDue > 0 ? ` · ${daysToDue} gün` : daysToDue === 0 ? " · bugün" : ""}
            </span>
          ) : (
            <Link to="/ayarlar" className="glass rounded-full px-2.5 py-1">
              Son ödeme gününü gir
            </Link>
          )}
        </div>
      </section>

      {pending && pending.items.length > 0 && (
        <Card className="flex flex-col px-[18px] pt-4 pb-1.5">
          <h2 className="text-[15px] font-bold">Kesime kadar gelecek</h2>
          <ul className="mt-1">
            {pending.items.map((item) => (
              <UpcomingRow key={item.key} item={item} cat={catById.get(item.categoryId)} />
            ))}
          </ul>
        </Card>
      )}

      <StatementList items={st?.items ?? []} loading={!st} catById={catById} onOpen={openEdit} />

      <p className="px-1 text-label leading-snug text-muted">
        Nakit harcamalar ve hesaptan ödenen düzenli ödemeler ekstreye girmez. Düzenli ödeme kartla ödeniyorsa ödemenin ayarlarından
        "Kartla ödeniyor"u aç.
      </p>
    </div>
  );
}

function StatementList({
  items,
  loading,
  catById,
  onOpen,
}: {
  items: Expense[];
  loading: boolean;
  catById: Map<string, Category>;
  onOpen: (e: Expense) => void;
}) {
  const today = useToday();
  if (loading) return null;
  if (items.length === 0)
    return (
      <Card className="px-[18px] py-2">
        <EmptyNote>Bu ekstrede kart harcaması yok.</EmptyNote>
      </Card>
    );
  const groups: { day: string; items: Expense[] }[] = [];
  for (const e of [...items].sort(newestFirst)) {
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
              <ExpenseRow key={e.id} expense={e} category={catById.get(e.categoryId)} statementTag={false} onOpen={onOpen} />
            ))}
          </ul>
        </div>
      ))}
    </Card>
  );
}
