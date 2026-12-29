import { Link } from "@tanstack/react-router";
import { useMemo, type ReactNode } from "react";
import { useCategories, useExpensesBetween, useLedger, useRecentExpenses, useRecurring } from "../../db/queries";
import { CALENDAR, periodOf, periodRange } from "../../domain/cycle";
import { addDays, addMonths, daysBetween, toEpochDay } from "../../domain/dates";
import { periodForecast, upcomingPeriods } from "../../domain/upcoming";
import { budgetRatio, monthlyBudget, monthToDate } from "../../domain/expenses";
import { greeting, monthFrom, relativeDay, shortDate } from "../../domain/format";
import { CashIcon, ChartIcon, ChevronRightIcon, EyeIcon, EyeOffIcon, TrendIcon } from "../../ui/icons";
import { usePrivacy, useMoney } from "../../ui/privacy";
import { useProfileName } from "../../ui/profile";
import { Card, EmptyNote, cx } from "../../ui/primitives";
import { CardCarousel } from "./CardCarousel";
import { Reminders, UpcomingWeek } from "./HomeCards";
import { useToday } from "../../ui/useToday";
import { useAssetSheets } from "../assets/AssetSheets";
import { useAssets } from "../assets/parts";
import { useCardSummary } from "../card/useCard";
import { ExpenseRow } from "../expenses/ExpenseRow";
import { useQuickAdd } from "../quick-add/QuickAdd";
import { PendingPayments } from "../recurring/PendingPayments";

const WEEKDAYS = ["Pazar", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi"];
const MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];

function dayMonth(day: string): string {
  return `${Number(day.slice(8, 10))} ${MONTHS[Number(day.slice(5, 7)) - 1]}`;
}

function longDate(day: string): string {
  // Epoch günü 0 = 1 Ocak 1970, Perşembe.
  const weekday = WEEKDAYS[(((toEpochDay(day) + 4) % 7) + 7) % 7]!;
  return `${dayMonth(day)} ${weekday}`;
}

export function HomePage() {
  const today = useToday();
  const privacy = usePrivacy();
  const name = useProfileName();
  const view = useAssets();
  const ledger = useLedger();
  const categories = useCategories();
  const recent = useRecentExpenses(3, today);
  const { openNew, openEdit } = useQuickAdd();
  const sheets = useAssetSheets();

  const catById = useMemo(() => new Map((categories ?? []).map((c) => [c.id, c])), [categories]);

  const loading = view === undefined || ledger === undefined || recent === undefined;
  const firstRun =
    !loading && recent.length === 0 && ledger.snapshots.length === 0 && ledger.movements.length === 0 && ledger.goldTrades.length === 0;


  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-col gap-3">
        <div className="flex h-11 items-center justify-between">
          <Link
            to="/ayarlar"
            aria-label="Ayarlar"
            className="flex size-11 items-center justify-center rounded-full bg-[#E6E0FF] text-[16px] font-extrabold text-accent-ink"
          >
            {name ? name.slice(0, 1).toLocaleUpperCase("tr") : "₺"}
          </Link>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={privacy.toggle}
              aria-label={privacy.hidden ? "Tutarları göster" : "Tutarları gizle"}
              aria-pressed={privacy.hidden}
              className="flex size-9 items-center justify-center rounded-full bg-surface text-muted shadow-[0_2px_8px_rgba(23,18,58,0.06)]"
            >
              {privacy.hidden ? <EyeOffIcon size={17} /> : <EyeIcon size={17} />}
            </button>
          <time
            dateTime={today}
            aria-label={longDate(today)}
            className="flex h-9 items-center rounded-full bg-surface px-3.5 text-[13px] font-semibold text-ink shadow-[0_2px_8px_rgba(23,18,58,0.06)]"
          >
            {dayMonth(today)}
          </time>
          </div>
        </div>
        <h1 className="text-[28px] leading-[1.2] font-bold tracking-[-0.02em]">
          <span className="text-accent">
            {greeting(new Date().getHours())}
            {name ? "," : ""}
          </span>
          {name && (
            <>
              <br />
              {name}
            </>
          )}
        </h1>
      </header>

      <CardCarousel
        label="Özet kartları"
        slides={[
          { id: "spend", label: "Bu ay harcama", content: <SpendCard today={today} /> },
          { id: "card", label: "Kart ekstresi", content: <StatementCard today={today} /> },
          { id: "wallet", label: "Cüzdan", content: <WalletCard today={today} /> },
          { id: "worth", label: "Net varlık", content: <WorthCard /> },
        ]}
      />

      <PendingPayments today={today} />

      {!firstRun && (
        <>
          <UpcomingWeek today={today} />
          <Reminders today={today} />
        </>
      )}

      {firstRun ? (
        <Card className="flex flex-col gap-3 p-5">
          <h2 className="text-[17px] font-bold">Hoş geldin</h2>
          <p className="text-body leading-relaxed text-muted">
            Veriler yalnızca bu cihazda tutulur. Başlamak için bir harcama ekle ya da hesabındaki bakiyeyi gir; getirin ikinci bakiye
            girişinden sonra hesaplanır.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={openNew} className="h-12 rounded-full bg-ink text-[14px] font-bold text-white">
              Harcama ekle
            </button>
            <button type="button" onClick={sheets.openBalance} className="h-12 rounded-full bg-accent-soft text-[14px] font-bold text-accent-ink">
              Bakiye gir
            </button>
          </div>
        </Card>
      ) : (
        <Card className="flex flex-col px-[18px] pt-3 pb-1.5">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-bold">Son işlemler</h2>
            <Link to="/harcamalar" search={{}} className="flex min-h-11 items-center text-[13px] font-semibold text-accent-ink">
              Tümü
            </Link>
          </div>
          {recent && recent.length === 0 && <EmptyNote>Henüz harcama yok. + ile ilk harcamanı ekle.</EmptyNote>}
          <ul>
            {(recent ?? []).map((e) => (
              <ExpenseRow key={e.id} expense={e} category={catById.get(e.categoryId)} meta={relativeDay(e.date, today)} iconSize={40} onOpen={openEdit} />
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

const MONTH_NAMES = MONTHS;

/** Kartların ortak üst satırı: küçük başlık ve uygulama adı + temassız simgesi. */
function CardTop({ title }: { title: string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="min-w-0 truncate text-[11px] font-bold tracking-[0.14em] uppercase opacity-80">{title}</span>
      <span className="flex items-center gap-1.5 opacity-90" aria-hidden="true">
        <span className="text-[15px] font-extrabold tracking-[-0.02em] italic">Finans</span>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M8.5 8.5a5 5 0 0 1 0 7M12 6a8.5 8.5 0 0 1 0 12M15.5 3.5a12 12 0 0 1 0 17" />
        </svg>
      </span>
    </div>
  );
}

/** Kartın alt satırındaki küçük etiket + değer, kart üstündeki "VALID THRU" gibi. */
function CardField({ label, children, align = "left" }: { label: string; children: ReactNode; align?: "left" | "right" }) {
  return (
    <span className={cx("flex min-w-0 flex-col gap-0.5", align === "right" && "items-end text-right")}>
      <span className="truncate text-[9.5px] font-bold tracking-[0.14em] uppercase opacity-65">{label}</span>
      <span className="truncate text-[13px] font-bold">{children}</span>
    </span>
  );
}

function AmountOrSkeleton({ loading, children, className }: { loading: boolean; children: ReactNode; className: string }) {
  return loading ? (
    <span className={cx("skeleton skeleton-on-dark h-[34px] w-[62%]", className)} aria-label="Yükleniyor" role="status" />
  ) : (
    <span className={className}>{children}</span>
  );
}

function SpendCard({ today }: { today: string }) {
  const money = useMoney();
  const categories = useCategories();
  // Harcama takvim ayıyla sayılır (nakit de, kart da); kart ekstresi ayrı kartta.
  const period = periodOf(today);
  const expenses = useExpensesBetween(periodRange(addMonths(period, -1)).from, today);
  const loading = expenses === undefined || categories === undefined;
  const mtd = monthToDate(expenses ?? [], today);
  // Ay sonu tahmini: harcanan + dönem bitmeden çıkacak düzenli ödemeler ve taksitler.
  const recurring = useRecurring();
  const future = useExpensesBetween(addDays(today, 1), periodRange(period).to);
  const forecast = recurring && future ? periodForecast(mtd.current, upcomingPeriods(recurring, future, today, CALENDAR, 1)[0]) : null;
  const budget = monthlyBudget(categories ?? []);
  const ratio = budgetRatio(mtd.current, budget);
  const left = budget !== null ? budget - mtd.current : null;

  return (
    <Link
      to="/harcamalar"
      search={{}}
      className={cx("bank-card card-dark flex flex-col justify-between p-[18px]", forecast && !loading && "has-forecast")}
    >
      <CardTop title={`Harcama · ${MONTH_NAMES[Number(period.slice(5, 7)) - 1]}`} />
      <div className="card-chip-row flex items-center justify-between">
        <span className="glass flex size-10 items-center justify-center rounded-[14px]" aria-hidden="true">
          <ChartIcon size={20} />
        </span>
        {mtd.change !== null && !loading && (
          <span className="glass rounded-full px-2.5 py-1 text-[11px] font-bold" title="Önceki ayın aynı günlerine göre">
            {monthFrom(mtd.prev)} {money.pct(mtd.change, { sign: "always" })}
          </span>
        )}
      </div>
      <div className="flex flex-col gap-1.5">
        <AmountOrSkeleton loading={loading} className="text-[32px] leading-none font-extrabold tracking-[-0.03em]">
          {money.tl(mtd.current)}
        </AmountOrSkeleton>
        {forecast && !loading && (
          // Kartta yalnızca tahmin, tam lira: "ödenecek" kırılımı Harcamalar'da (harcama 0 iken iki rakam aynıydı).
          <span className="truncate text-[12px] font-semibold opacity-80">
            Ay sonu ≈ {money.tl(forecast.total, { decimals: 0 })}
          </span>
        )}
      </div>
      <div className="flex items-end justify-between gap-3">
        {budget !== null && ratio !== null ? (
          <>
            <CardField label="Bütçe">{money.tl(budget)}</CardField>
            <CardField label={left !== null && left < 0 ? "Aşım" : "Kalan"}>{money.tl(Math.abs(left ?? 0))}</CardField>
            <CardField label="Kullanım" align="right">
              {money.pct(ratio, { digits: 0 })}
            </CardField>
          </>
        ) : (
          <>
            <CardField label="Bütçe">Belirlenmedi</CardField>
            <ChevronRightIcon size={16} className="mb-0.5 opacity-80" />
          </>
        )}
      </div>
    </Link>
  );
}

/** Kredi kartı: süren ekstre ve son kesilen ekstrenin son ödemesi. Çip yalnızca burada (ödeme aracı). */
function StatementCard({ today }: { today: string }) {
  const money = useMoney();
  const card = useCardSummary(today);
  const loading = card === undefined;
  const expected = card && card.open.pendingTotal > 0 ? card.open.total + card.open.pendingTotal : null;
  const due = card?.closed.due ?? null;
  const daysToDue = due ? daysBetween(today, due) : null;

  return (
    <Link to="/harcamalar/ekstre" search={{}} className="bank-card card-violet has-forecast flex flex-col justify-between p-[18px]">
      <CardTop title={`${card ? MONTH_NAMES[Number(card.open.period.slice(5, 7)) - 1] : "Kart"} ekstresi`} />
      <div className="card-chip-row flex items-center justify-between">
        <span className="card-chip" aria-hidden="true" />
        {daysToDue !== null && daysToDue >= 0 && daysToDue <= 10 && card!.closed.total > 0 && (
          <span className="glass rounded-full px-2.5 py-1 text-[11px] font-bold">
            {daysToDue === 0 ? "Son ödeme bugün" : `Son ödemeye ${daysToDue} gün`}
          </span>
        )}
      </div>
      <div className="flex flex-col gap-1.5">
        <AmountOrSkeleton loading={loading} className="text-[32px] leading-none font-extrabold tracking-[-0.03em]">
          {money.tl(card?.open.total ?? 0)}
        </AmountOrSkeleton>
        {card && (
          <span className="truncate text-[12px] font-semibold opacity-80">
            Kesim {shortDate(card.open.to)}
            {expected !== null && <> · ≈ {money.tl(expected, { decimals: 0 })}</>}
          </span>
        )}
      </div>
      <div className="flex items-end justify-between gap-3">
        <CardField label={`${card ? MONTH_NAMES[Number(card.closed.period.slice(5, 7)) - 1] : ""} ekstresi`}>
          {money.tl(card?.closed.total ?? 0)}
        </CardField>
        {/* Son ödeme hep önümüzdeki haftalarda: yıl gereksiz. */}
        <CardField label="Son ödeme" align="right">
          {due ? shortDate(due) : "—"}
        </CardField>
      </div>
    </Link>
  );
}

function WorthCard() {
  const money = useMoney();
  const view = useAssets();
  const loading = view === undefined;
  const profit = view?.account.month && view.account.annualRate !== null ? view.account.month.profit : null;
  const estimated = view?.account.estimate.status === "estimated";
  const empty = view !== undefined && !view.account.hasSnapshot && view.gold.position.grams === 0;

  return (
    <Link to="/varliklar/ozet" className="bank-card card-gold flex flex-col justify-between p-[18px]">
      <CardTop title="Net varlık" />
      <div className="flex items-center justify-between">
        <span className="glass flex size-10 items-center justify-center rounded-[14px]" aria-hidden="true">
          <TrendIcon size={20} />
        </span>
        {view?.account.annualRate != null && (
          <span className="glass rounded-full px-2.5 py-1 text-[11px] font-bold">yıllık {money.pct(view.account.annualRate)}</span>
        )}
      </div>
      <AmountOrSkeleton loading={loading} className="text-[32px] leading-none font-extrabold tracking-[-0.03em]">
        {money.tl(view?.worth.total ?? 0)}
        {estimated && <span className="sr-only"> (bugün için tahmini)</span>}
      </AmountOrSkeleton>
      <div className="flex items-end justify-between gap-3">
        {empty ? (
          <>
            <CardField label="Başlangıç">Bakiyeni gir, getirin görünsün</CardField>
            <ChevronRightIcon size={16} className="mb-0.5 flex-none opacity-80" />
          </>
        ) : (
          <>
            <CardField label="Bu ay">{profit !== null ? money.delta(profit, { decimals: 0 }) : "—"}</CardField>
            <CardField label="Hesap">{money.tl(view?.account.balance ?? 0)}</CardField>
            {view && view.pots.length > 0 && <CardField label="Serbest">{money.tl(Math.max(0, view.unallocated))}</CardField>}
            <CardField label="Altın" align="right">
              {money.tl(view?.gold.value ?? 0)}
            </CardField>
          </>
        )}
      </div>
    </Link>
  );
}

/** Cüzdan: kayıtlara göre nakit. Kart biçiminde ama çipsiz; dokununca cüzdan (sayım) açılır. */
function WalletCard({ today }: { today: string }) {
  const money = useMoney();
  const view = useAssets();
  const sheets = useAssetSheets();
  const cash = view?.cash;
  const loading = cash === undefined;

  return (
    <button type="button" onClick={sheets.openCash} className="bank-card card-wallet flex w-full flex-col justify-between p-[18px] text-left">
      <CardTop title="Cüzdan" />
      <div className="flex items-center justify-between">
        <span className="glass flex size-10 items-center justify-center rounded-[14px]" aria-hidden="true">
          <CashIcon size={20} />
        </span>
        {cash && cash.balance < 0 && <span className="glass rounded-full px-2.5 py-1 text-[11px] font-bold">Saymak gerek</span>}
      </div>
      <AmountOrSkeleton loading={loading} className="text-[32px] leading-none font-extrabold tracking-[-0.03em]">
        {money.tl(cash?.balance ?? 0)}
      </AmountOrSkeleton>
      <div className="flex items-end justify-between gap-3">
        {cash?.empty ? (
          <>
            <CardField label="Başlangıç">Nakit ekle ya da hesaptan çek</CardField>
            <ChevronRightIcon size={16} className="mb-0.5 flex-none opacity-80" />
          </>
        ) : (
          <>
            <CardField label="Bu ay harcanan">{money.tl(cash?.monthSpent ?? 0)}</CardField>
            <CardField label="Bu ay giren">{money.tl(cash?.monthIn ?? 0)}</CardField>
            <CardField label="Son sayım" align="right">
              {cash?.lastCount ? shortDate(cash.lastCount.date, today) : "—"}
            </CardField>
          </>
        )}
      </div>
    </button>
  );
}
