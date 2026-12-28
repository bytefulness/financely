import { useMemo, useState } from "react";
import { PROFIT_ACCOUNT_ID } from "../../db";
import { useCategories, useExpensesBetween, useLedger } from "../../db/queries";
import { periodRange } from "../../domain/cycle";
import { addMonths, type MonthKey } from "../../domain/dates";
import { periodSpan, useCutoff } from "../../ui/cycle";
import { isFutureMonth } from "../../domain/expenses";
import { monthFrom, monthName, monthShort } from "../../domain/format";
import { formatTL } from "../../domain/money";
import { claudeSummary, diffSentence, monthReport, type Highlight } from "../../domain/summary";
import { CopyIcon } from "../../ui/icons";
import { useMoney } from "../../ui/privacy";
import { BackHeader, Card, EmptyNote, SrOnly, cx } from "../../ui/primitives";
import { Sheet } from "../../ui/Sheet";
import { toast } from "../../ui/Toast";
import { useToday } from "../../ui/useToday";

/** "Yeme-içme arttı", "Alışveriş azaldı", "Yeni abonelik". */
function highlightText(h: Highlight): string {
  if (h.kind === "up") return `${h.name} arttı`;
  if (h.kind === "down") return `${h.name} azaldı`;
  return `Yeni ${h.name.toLocaleLowerCase("tr")}`;
}

export function ReportPage({ month }: { month: MonthKey }) {
  const today = useToday();
  const money = useMoney();
  const categories = useCategories();
  const ledger = useLedger();
  const cutoff = useCutoff();
  // Süren dönemde ileri tarihli taksitler henüz harcama değil.
  const to = periodRange(month, cutoff).to;
  const expenses = useExpensesBetween(periodRange(addMonths(month, -5), cutoff).from, to < today ? to : today);
  const span = periodSpan(month, cutoff);
  const [fallback, setFallback] = useState<string | null>(null);

  const report = useMemo(() => {
    if (!categories || !ledger || !expenses) return null;
    return monthReport({ month, today, expenses, categories, ledger, accountId: PROFIT_ACCOUNT_ID, cutoff });
  }, [month, today, expenses, categories, ledger, cutoff]);

  if (isFutureMonth(month, today, cutoff)) {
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
      toast("Özet kopyalandı · Claude'a yapıştırabilirsin", "tick");
    } catch {
      setFallback(text);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <BackHeader title={`${monthName(month)} özeti`} back="/harcamalar" />

      <section className="card-violet flex flex-col gap-4 rounded-card-lg p-5">
        <div className="flex flex-col gap-1">
          <span className="text-[13px] font-semibold">
            {report.partial ? "Bugüne kadar harcama" : "Toplam harcama"}
            {span && <span className="opacity-80"> · {span}</span>}
          </span>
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
          <span className="text-label font-semibold text-muted">ort. {money.tl(Math.round(report.historyAverage / 100) * 100)}</span>
        </div>
        <div className="flex h-[110px] items-end gap-3.5" aria-hidden="true">
          {report.history.map((h, i) => {
            const last = i === report.history.length - 1;
            return (
              <div key={h.month} className="group relative flex h-full flex-1 flex-col items-center justify-end">
                <span
                  className={cx("w-full max-w-[42px] flex-none rounded-[10px]", last ? "shadow-[0_6px_14px_rgba(108,76,245,0.3)]" : "bg-[#EEEAFB]")}
                  style={{
                    height: `${Math.max(h.total > 0 ? 6 : 3, (h.total / maxBar) * 106)}px`,
                    background: last ? "linear-gradient(180deg,#8B6BFF,#5532EE)" : undefined,
                  }}
                />
                {h.total > 0 && !money.hidden && (
                  <span className="pointer-events-none absolute -top-6 hidden rounded-md bg-ink px-1.5 py-0.5 text-[11px] font-bold whitespace-nowrap text-white group-hover:block">
                    {formatTL(h.total)}
                  </span>
                )}
              </div>
            );
          })}
        </div>
        <div className="-mt-1 flex gap-3.5" aria-hidden="true">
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

      <Card className="flex flex-col gap-2 px-[18px] py-4">
        <h2 className="pb-1 text-[15px] font-bold">Öne çıkanlar</h2>
        {report.highlights.length === 0 && (
          <EmptyNote>{report.prevTotal === 0 ? "Kıyas için önceki ayın harcaması yok." : "Kategorilerde belirgin bir değişim yok."}</EmptyNote>
        )}
        <ul className="flex flex-col gap-2.5 pt-1 pb-2">
          {report.highlights.map((h) => (
            <li key={h.kind} className="flex items-baseline justify-between gap-3 text-[14px]">
              <span className="min-w-0 truncate font-medium">{highlightText(h)}</span>
              <span className={cx("font-bold tabular-nums", h.diff < 0 ? "text-accent-ink" : "text-ink")}>
                {money.hidden ? "••••" : `${h.diff < 0 ? "−" : "+"}${formatTL(Math.abs(h.diff))}`}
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
          className="h-72 w-full rounded-[18px] border border-line p-3 font-mono text-[16px] leading-snug"
        />
      </Sheet>
    </div>
  );
}
