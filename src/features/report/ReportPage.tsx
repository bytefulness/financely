import { useMemo, useState } from "react";
import { PROFIT_ACCOUNT_ID } from "../../db";
import { useCategories, useExpensesBetween, useLedger } from "../../db/queries";
import { addMonths, firstDayOfMonth, lastDayOfMonth, type MonthKey } from "../../domain/dates";
import { isFutureMonth } from "../../domain/expenses";
import { monthFrom, monthName, monthShort } from "../../domain/format";
import { formatTL } from "../../domain/money";
import { claudeSummary, diffSentence, monthReport, type Highlight } from "../../domain/summary";
import { CategoryIcon } from "../../ui/categoryIcons";
import { ArrowDownIcon, ArrowUpIcon, CopyIcon } from "../../ui/icons";
import { useMoney } from "../../ui/privacy";
import { BackHeader, Card, EmptyNote, IconTile, SrOnly, cx } from "../../ui/primitives";
import { Sheet } from "../../ui/Sheet";
import { toast } from "../../ui/Toast";
import { useToday } from "../../ui/useToday";

const HIGHLIGHT_TEXT: Record<Highlight["kind"], string> = {
  up: "en çok artan",
  down: "en çok azalan",
  new: "bu ay yeni",
};

export function ReportPage({ month }: { month: MonthKey }) {
  const today = useToday();
  const money = useMoney();
  const categories = useCategories();
  const ledger = useLedger();
  const expenses = useExpensesBetween(firstDayOfMonth(addMonths(month, -5)), lastDayOfMonth(month));
  const [fallback, setFallback] = useState<string | null>(null);

  const report = useMemo(() => {
    if (!categories || !ledger || !expenses) return null;
    return monthReport({ month, today, expenses, categories, ledger, accountId: PROFIT_ACCOUNT_ID });
  }, [month, today, expenses, categories, ledger]);

  const iconOf = useMemo(() => new Map((categories ?? []).map((c) => [c.id, c.icon])), [categories]);

  if (isFutureMonth(month, today)) {
    return (
      <div className="flex flex-col gap-4">
        <BackHeader title={`${monthName(month)} özeti`} back="/harcamalar" />
        <EmptyNote>Bu ay henüz gelmedi.</EmptyNote>
      </div>
    );
  }
  if (!report) return <BackHeader title={`${monthName(month)} özeti`} back="/harcamalar" />;

  const diff = diffSentence(report);
  const maxBar = Math.max(...report.history.map((h) => h.total), 1);

  async function copy() {
    const text = claudeSummary(report!);
    try {
      await navigator.clipboard.writeText(text);
      toast("Özet kopyalandı · Claude'a yapıştırabilirsin");
    } catch {
      setFallback(text);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <BackHeader title={`${monthName(month)} özeti`} back="/harcamalar" />

      <section className="card-violet flex flex-col gap-4 rounded-card-lg p-5">
        <div className="flex flex-col gap-1">
          <span className="text-[13px] font-semibold">{report.partial ? "Bugüne kadar harcama" : "Toplam harcama"}</span>
          <span className="text-[36px] leading-[1.05] font-extrabold tracking-[-0.03em]">{money.tl(report.total)}</span>
          {diff && <span className="text-label font-semibold opacity-90">{money.hidden ? `${monthFrom(addMonths(month, -1))} ••••` : diff}</span>}
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <div className="glass flex flex-col gap-1 rounded-glass p-3">
            <span className="text-[11px] font-semibold opacity-85">Tasarruf oranı</span>
            <span className="text-[20px] font-extrabold">{report.savingsRate === null ? "—" : money.pct(report.savingsRate, { digits: 0 })}</span>
          </div>
          <div className="glass flex flex-col gap-1 rounded-glass p-3">
            <span className="text-[11px] font-semibold opacity-85">Varlık değişimi</span>
            <span className="text-[20px] font-extrabold">{report.assetChange === null ? "—" : money.delta(report.assetChange, { decimals: 0 })}</span>
          </div>
        </div>
      </section>

      <Card as="figure" className="m-0 flex flex-col gap-3 p-[18px]">
        <div className="flex items-baseline justify-between">
          <h2 className="text-[15px] font-bold">Son 6 ay</h2>
          <span className="text-label font-semibold text-muted">ort. {money.tl(report.historyAverage)}</span>
        </div>
        <div className="relative flex h-[140px] items-end gap-2.5 pt-7" aria-hidden="true">
          {report.historyAverage > 0 && (
            <div
              className="pointer-events-none absolute inset-x-0 border-t border-line"
              style={{ bottom: `${(report.historyAverage / maxBar) * 112}px` }}
            />
          )}
          {report.history.map((h, i) => {
            const last = i === report.history.length - 1;
            return (
              <div key={h.month} className="group relative flex h-full flex-1 flex-col items-center justify-end">
                {last && h.total > 0 && (
                  <span className="mb-1 text-[11px] font-bold whitespace-nowrap text-ink">{money.hidden ? "••••" : formatTL(h.total)}</span>
                )}
                <span
                  className={cx("relative w-full max-w-[34px] flex-none rounded-t-[6px] rounded-b-[3px]", last ? "" : "bg-[#EEEAFB]")}
                  style={{
                    height: `${Math.max(h.total > 0 ? 4 : 2, (h.total / maxBar) * 112)}px`,
                    background: last ? "linear-gradient(180deg,#8B6BFF,#5532EE)" : undefined,
                  }}
                />
                {!last && h.total > 0 && !money.hidden && (
                  <span className="pointer-events-none absolute -top-1 hidden rounded-md bg-ink px-1.5 py-0.5 text-[11px] font-bold whitespace-nowrap text-white group-hover:block">
                    {formatTL(h.total)}
                  </span>
                )}
              </div>
            );
          })}
        </div>
        <div className="-mt-1 flex gap-2.5" aria-hidden="true">
          {report.history.map((h, i) => (
            <span key={h.month} className={cx("flex-1 text-center text-[11px] font-semibold", i === 5 ? "text-ink" : "text-faint")}>
              {monthShort(h.month)}
            </span>
          ))}
        </div>
        <figcaption>
          <SrOnly>
            <table>
              <caption>Son 6 ayın harcaması</caption>
              <tbody>
                {report.history.map((h) => (
                  <tr key={h.month}>
                    <th scope="row">{monthName(h.month)}</th>
                    <td>{money.tl(h.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </SrOnly>
        </figcaption>
      </Card>

      <Card className="flex flex-col px-[18px] pt-3.5 pb-1.5">
        <h2 className="pb-1 text-[15px] font-bold">Öne çıkanlar</h2>
        {report.highlights.length === 0 && (
          <EmptyNote>{report.prevTotal === 0 ? "Kıyas için önceki ayın harcaması yok." : "Kategorilerde belirgin bir değişim yok."}</EmptyNote>
        )}
        <ul>
          {report.highlights.map((h) => (
            <li key={h.kind} className="flex min-h-[62px] items-center gap-3 border-b border-line-soft last:border-0">
              <IconTile size={40}>
                <CategoryIcon icon={iconOf.get(h.id) ?? "tag"} />
              </IconTile>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate text-body">
                  <b className="font-bold">{h.name}</b> {HIGHLIGHT_TEXT[h.kind]}
                </span>
                <span className="text-label text-muted">
                  {h.kind === "new" ? `${monthName(addMonths(month, -1))} harcaması yoktu` : `${monthName(addMonths(month, -1))}: ${money.tl(h.prevTotal)}`}
                </span>
              </span>
              <span className={cx("flex items-center gap-1 text-body font-bold", h.diff < 0 ? "text-accent-ink" : "text-ink")}>
                {h.diff < 0 ? <ArrowDownIcon size={14} /> : <ArrowUpIcon size={14} />}
                {money.hidden ? "••••" : formatTL(Math.abs(h.diff))}
              </span>
            </li>
          ))}
        </ul>
      </Card>

      <button
        type="button"
        onClick={copy}
        className="flex h-14 items-center justify-center gap-2 rounded-full bg-ink text-[15px] font-bold text-white shadow-nav"
      >
        <CopyIcon size={18} />
        Claude için özeti kopyala
      </button>
      <p className="-mt-2 text-center text-label leading-normal font-medium text-muted">
        Özette isim, not ve gün tarihi yer almaz; kumbaralar numarayla anılır.
      </p>

      <Sheet open={fallback !== null} onClose={() => setFallback(null)} title="Özeti kopyala">
        <p className="text-label text-muted">Pano erişimi yok. Metni seçip kopyalayabilirsin.</p>
        <textarea
          readOnly
          value={fallback ?? ""}
          onFocus={(e) => e.currentTarget.select()}
          className="h-72 w-full rounded-[18px] border border-line p-3 font-mono text-[12px] leading-relaxed"
        />
      </Sheet>
    </div>
  );
}
