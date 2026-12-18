import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { useCategories, useExpensesBetween, useRecurring } from "../../db/queries";
import { periodOf, periodRange } from "../../domain/cycle";
import { addDays, addMonths } from "../../domain/dates";
import { monthLabel, monthShort, shortDate } from "../../domain/format";
import { installmentLabel } from "../../domain/installments";
import type { Category } from "../../domain/schemas";
import { UPCOMING_PERIODS, upcomingPeriods, type UpcomingItem, type UpcomingPeriod } from "../../domain/upcoming";
import { CategoryIcon } from "../../ui/categoryIcons";
import { useCutoff } from "../../ui/cycle";
import { ChevronRightIcon } from "../../ui/icons";
import { useMoney } from "../../ui/privacy";
import { BackHeader, Card, EmptyNote, IconTile, cx } from "../../ui/primitives";
import { useToday } from "../../ui/useToday";

/** Önümüzdeki dönemlerde çıkacaklar: düzenli ödemeler (tahmin) ve ileri tarihli taksitler. */
export function UpcomingPage() {
  const today = useToday();
  const cutoff = useCutoff();
  const money = useMoney();
  const recurring = useRecurring();
  const categories = useCategories();
  const lastDay = periodRange(addMonths(periodOf(today, cutoff), UPCOMING_PERIODS - 1), cutoff).to;
  const future = useExpensesBetween(addDays(today, 1), lastDay);
  const [picked, setPicked] = useState(0);
  const catById = new Map((categories ?? []).map((c) => [c.id, c]));

  const loading = recurring === undefined || future === undefined;
  const periods = loading ? [] : upcomingPeriods(recurring, future, today, cutoff);
  const total = periods.reduce((s, p) => s + p.total, 0);
  const max = Math.max(1, ...periods.map((p) => p.total));
  const sel = periods[picked];

  return (
    <div className="flex flex-col gap-4">
      <BackHeader title="Gelecek aylar" back="/harcamalar" />
      <p className="text-[13px] leading-normal font-medium text-muted">
        Düzenli ödemelerin ve taksitlerin önümüzdeki aylarda ne kadar tutacağı. Düzenli ödemeler bugünkü tutarlarıyla tahmindir.
      </p>

      <Card className="flex flex-col gap-4 p-[18px]">
        <div className="flex items-end justify-between gap-3">
          <span className="flex flex-col gap-1">
            <span className="text-label font-semibold text-muted">Önümüzdeki {UPCOMING_PERIODS} ay</span>
            <span className={cx("text-[30px] leading-none font-extrabold tracking-[-0.03em]", loading && "text-line")}>
              {loading ? "₺—" : money.tl(total)}
            </span>
          </span>
          {!loading && total > 0 && <span className="pb-0.5 text-label text-muted">ayda ort. {money.tl(Math.round(total / UPCOMING_PERIODS / 100) * 100)}</span>}
        </div>
        <div role="group" aria-label="Aylara göre toplam" className="grid h-[128px] grid-cols-6 items-end gap-2">
          {periods.map((p, i) => {
            const on = i === picked;
            const h = p.total === 0 ? 4 : Math.max(8, Math.round((p.total / max) * 92));
            return (
              <button
                key={p.period}
                type="button"
                aria-pressed={on}
                aria-label={`${monthLabel(p.period)}: ${money.tl(p.total)}`}
                onClick={() => setPicked(i)}
                className="flex h-full min-w-0 flex-col items-center justify-end gap-1.5"
              >
                <span
                  className={cx(
                    "w-full max-w-[34px] rounded-t-[8px] rounded-b-[3px] transition-[height,background-color] duration-300",
                    on ? "bg-accent" : "bg-[#E6E0FF]",
                  )}
                  style={{ height: h }}
                />
                <span className={cx("text-[11.5px]", on ? "font-bold text-ink" : "font-medium text-muted")}>
                  {i === 0 ? "Bu ay" : monthShort(p.period)}
                </span>
              </button>
            );
          })}
        </div>
      </Card>

      {sel && <PeriodCard period={sel} first={picked === 0} cutoff={cutoff} catById={catById} />}

      <Link to="/harcamalar/duzenli" className="flex min-h-[60px] items-center gap-3 rounded-card bg-surface px-[18px] shadow-soft">
        <span className="flex min-w-0 flex-1 flex-col gap-px">
          <span className="text-[15px] font-bold">Düzenli ödemeleri yönet</span>
          <span className="truncate text-label text-muted">Ekle, tutarı ya da günü değiştir</span>
        </span>
        <ChevronRightIcon size={16} />
      </Link>
    </div>
  );
}

function PeriodCard({
  period: p,
  first,
  cutoff,
  catById,
}: {
  period: UpcomingPeriod;
  first: boolean;
  cutoff: number;
  catById: Map<string, Category>;
}) {
  const money = useMoney();
  return (
    <Card className="flex flex-col px-[18px] pt-4 pb-1.5">
      <div className="flex items-start justify-between gap-3">
        <span className="flex flex-col gap-0.5">
          <h2 className="text-[17px] font-bold">{monthLabel(p.period)}</h2>
          <span className="text-label text-muted">
            {first ? "Bugünden sonra kalanlar" : cutoff ? `${shortDate(p.from)} – ${shortDate(p.to)}` : `${p.items.length} ödeme`}
          </span>
        </span>
        <span className="text-[20px] font-extrabold tracking-[-0.02em]">{money.tl(p.total)}</span>
      </div>
      {p.total > 0 && (
        <div className="mt-3 flex gap-2">
          <Split label="Düzenli" value={money.tl(p.recurringTotal)} />
          <Split label="Taksit" value={money.tl(p.installmentTotal)} />
        </div>
      )}
      {p.items.length === 0 ? (
        <div className="py-4">
          <EmptyNote>Bu dönem için planlı ödeme yok.</EmptyNote>
        </div>
      ) : (
        <ul className="mt-2">
          {p.items.map((item) => (
            <Row key={item.key} item={item} cat={catById.get(item.categoryId)} />
          ))}
        </ul>
      )}
    </Card>
  );
}

function Split({ label, value }: { label: string; value: string }) {
  return (
    <span className="flex flex-1 flex-col gap-0.5 rounded-[14px] bg-line-soft px-3 py-2">
      <span className="text-[11.5px] font-semibold text-muted">{label}</span>
      <span className="text-[14px] font-bold">{value}</span>
    </span>
  );
}

function Row({ item, cat }: { item: UpcomingItem; cat: Category | undefined }) {
  const money = useMoney();
  const title = item.kind === "recurring" ? item.name : item.title || cat?.name || "Harcama";
  const sub =
    item.kind === "recurring"
      ? item.overdue
        ? "Düzenli · onay bekliyor"
        : `Düzenli${item.auto ? " · otomatik" : ""}`
      : item.kind === "installment"
        ? `${installmentLabel(item)}${item.title && cat ? ` · ${cat.name}` : ""}`
        : "İleri tarihli";
  return (
    <li className="flex min-h-[60px] items-center gap-3 border-b border-line-soft last:border-0">
      <IconTile size={38}>
        <CategoryIcon icon={cat?.icon ?? "tag"} size={18} />
      </IconTile>
      <span className="flex min-w-0 flex-1 flex-col gap-px">
        <span className="truncate text-body">{title}</span>
        <span className={cx("truncate text-label", item.kind === "recurring" && item.overdue ? "font-semibold text-[#7A4B00]" : "text-muted")}>
          {sub}
        </span>
      </span>
      <span className="flex flex-none flex-col items-end gap-px">
        <span className="text-body font-bold">{money.tl(item.amount)}</span>
        <span className="text-label text-muted">{shortDate(item.date)}</span>
      </span>
    </li>
  );
}
