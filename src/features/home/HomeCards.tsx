import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { PROFIT_ACCOUNT_ID } from "../../db";
import { useCategories, useExpensesBetween, useLedger, useRecurring } from "../../db/queries";
import { allowanceBasis, AVERAGE_PERIODS, dailyAllowance } from "../../domain/allowance";
import { periodOf, periodRange } from "../../domain/cycle";
import { addDays, addMonths, daysBetween, monthOf, type Day } from "../../domain/dates";
import { monthlyBudget } from "../../domain/expenses";
import { shortDate } from "../../domain/format";
import { installmentLabel } from "../../domain/installments";
import { reminders, type Reminder } from "../../domain/reminders";
import type { Category } from "../../domain/schemas";
import { upcomingPeriods, type UpcomingItem } from "../../domain/upcoming";
import { CategoryIcon } from "../../ui/categoryIcons";
import { useCutoff } from "../../ui/cycle";
import { BankIcon, ChevronRightIcon, CloseIcon, GoldIcon } from "../../ui/icons";
import { useMoney } from "../../ui/privacy";
import { Card, IconTile, cx } from "../../ui/primitives";
import { useAssetSheets } from "../assets/AssetSheets";
import { useAssets } from "../assets/parts";

/** Pay tahmindir: kalan tam liraya aşağı, aşım yukarı yuvarlanır. */
const floorLira = (k: number) => Math.floor(k / 100) * 100;
const ceilLira = (k: number) => Math.ceil(k / 100) * 100;

/** "Yarın", "3 gün sonra". */
function untilText(day: Day, today: Day): string {
  const n = daysBetween(today, day);
  return n <= 0 ? "Bugün" : n === 1 ? "Yarın" : `${n} gün sonra`;
}

/** Bu dönemin harcamaları, düzenli ödemeler ve ileri tarihli harcamalar (iki dönem) tek yerden. */
function usePeriodData(today: Day) {
  const cutoff = useCutoff();
  const period = periodOf(today, cutoff);
  const range = periodRange(period, cutoff);
  const history = useExpensesBetween(periodRange(addMonths(period, -AVERAGE_PERIODS), cutoff).from, range.to);
  const future = useExpensesBetween(addDays(today, 1), periodRange(addMonths(period, 1), cutoff).to);
  const recurring = useRecurring();
  const categories = useCategories();
  const upcoming = recurring && future ? upcomingPeriods(recurring, future, today, cutoff, 2) : undefined;
  return { cutoff, range, history, upcoming, categories };
}

/**
 * "Bugün harcayabileceğin": bütçe (yoksa son 3 ayın ortalaması) − harcanan − dönem bitmeden çıkacak
 * bilinen ödemeler, kalan günlere bölünür. Dayanak yoksa (bütçe de geçmiş de yok) çizilmez.
 */
export function AllowanceCard({ today }: { today: Day }) {
  const money = useMoney();
  const { cutoff, range, history, upcoming, categories } = usePeriodData(today);
  if (!history || !upcoming || !categories) return null;
  const basis = allowanceBasis(monthlyBudget(categories), history, today, cutoff);
  if (!basis) return null;
  const a = dailyAllowance(
    basis,
    history.filter((e) => e.date >= range.from),
    upcoming[0],
    today,
    cutoff,
  );
  // Bugünkü harcamayla birlikte dönemde kalan; bitti ise günlük pay anlamını yitirir.
  const leftInPeriod = a.remaining - a.todaySpent;
  const periodOver = leftInPeriod <= 0;
  const dayOver = !periodOver && a.leftToday < 0;
  const used = a.perDay > 0 ? Math.min(1, a.todaySpent / a.perDay) : 1;

  return (
    <Card className="flex flex-col gap-3 px-[18px] py-4" aria-labelledby="allowance-title">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 id="allowance-title" className="text-[13px] font-semibold text-muted">
            {periodOver ? "Bu dönemki payın bitti" : dayOver ? "Bugünkü payı aştın" : "Bugün harcayabileceğin"}
          </h2>
          <span className={cx("text-[30px] leading-none font-extrabold tracking-[-0.02em]", (periodOver || dayOver) && "text-negative")}>
            {periodOver ? money.tl(ceilLira(-leftInPeriod)) : dayOver ? money.tl(ceilLira(-a.leftToday)) : money.tl(floorLira(a.leftToday))}
            {(periodOver || dayOver) && leftInPeriod !== 0 && <span className="ml-1.5 text-[15px] font-bold">fazla</span>}
          </span>
        </div>
        <span className="flex-none rounded-full bg-accent-soft px-2.5 py-1 text-label font-bold text-accent-ink">
          {basis.kind === "budget" ? "Bütçene göre" : "Ortalamana göre"}
        </span>
      </div>

      {!periodOver && (
        <div className="flex flex-col gap-1.5">
          <div className="h-1.5 overflow-hidden rounded-full bg-accent-soft" aria-hidden="true">
            <div className={cx("h-full rounded-full", dayOver ? "bg-negative" : "bg-accent")} style={{ width: `${Math.round(used * 100)}%` }} />
          </div>
          <p className="text-label text-muted">
            Günlük pay {money.tl(a.perDay)} · bugün {money.tl(a.todaySpent)} harcadın
          </p>
        </div>
      )}

      <p className="border-t border-line-soft pt-2.5 text-label leading-snug text-muted">
        {periodOver
          ? `Dönem sonuna ${a.daysLeft} gün var. `
          : `Dönemde ${money.tl(floorLira(Math.max(0, leftInPeriod)))} kaldı · ${a.daysLeft} gün. `}
        {a.committed > 0 && `Dönem bitmeden çıkacak ${money.tl(a.committed)} ödeme düşüldü. `}
        {basis.kind === "average" && (
          <>
            Bütçe girilmediği için son {basis.periods === 1 ? "ayın" : `${basis.periods} ayın ortalaması`} ({money.tl(basis.amount)}) esas alındı.{" "}
            <Link to="/harcamalar/kategoriler" className="font-semibold text-accent-ink">
              Bütçe belirle
            </Link>
          </>
        )}
      </p>
    </Card>
  );
}

const UPCOMING_DAYS = 7;
const UPCOMING_SHOWN = 4;

/** Önümüzdeki 7 günde çıkacak düzenli ödemeler ve taksitler. Onay bekleyenler "Bekleyen ödemeler"de. */
export function UpcomingWeek({ today }: { today: Day }) {
  const money = useMoney();
  const { upcoming, categories } = usePeriodData(today);
  if (!upcoming || !categories) return null;
  const until = addDays(today, UPCOMING_DAYS);
  const items = upcoming
    .flatMap((p) => p.items)
    .filter((i) => i.date > today && i.date <= until && !(i.kind === "recurring" && i.overdue));
  if (items.length === 0) return null;
  const catById = new Map(categories.map((c) => [c.id, c]));
  const total = items.reduce((s, i) => s + i.amount, 0);

  return (
    <Card className="flex flex-col px-[18px] pt-3 pb-1.5" aria-labelledby="upcoming-title">
      <div className="flex items-center justify-between gap-3">
        <h2 id="upcoming-title" className="text-[15px] font-bold">
          Önümüzdeki 7 gün <span className="font-semibold text-muted">· {money.tl(total)}</span>
        </h2>
        <Link to="/harcamalar/gelecek" className="flex min-h-11 items-center text-[13px] font-semibold text-accent-ink">
          Tümü
        </Link>
      </div>
      <ul>
        {items.slice(0, UPCOMING_SHOWN).map((item) => (
          <UpcomingRow key={item.key} item={item} cat={catById.get(item.categoryId)} today={today} />
        ))}
      </ul>
      {items.length > UPCOMING_SHOWN && (
        <Link to="/harcamalar/gelecek" className="flex min-h-11 items-center justify-center text-[13px] font-semibold text-accent-ink">
          {items.length - UPCOMING_SHOWN} ödeme daha
        </Link>
      )}
    </Card>
  );
}

function UpcomingRow({ item, cat, today }: { item: UpcomingItem; cat: Category | undefined; today: Day }) {
  const money = useMoney();
  const title = item.kind === "recurring" ? item.name : item.note || cat?.name || "Harcama";
  const kind = item.kind === "recurring" ? (item.auto ? "Düzenli · otomatik" : "Düzenli") : item.kind === "installment" ? installmentLabel(item) : "İleri tarihli";
  return (
    <li className="flex min-h-[58px] items-center gap-3 border-b border-line-soft last:border-0">
      <IconTile size={38}>
        <CategoryIcon icon={cat?.icon ?? "tag"} size={18} />
      </IconTile>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-body">{title}</span>
        <span className="truncate text-label text-muted">
          {untilText(item.date, today)} · {kind}
        </span>
      </span>
      <span className="flex-none text-body font-bold">{money.tl(item.amount)}</span>
    </li>
  );
}

const DISMISS_KEY = "finans:dismissed";
/** Kapatılan hatırlatma bakiye için o ay, altın fiyatı için 7 gün görünmez. */
const GOLD_SNOOZE_DAYS = 7;

function readDismissed(): Partial<Record<Reminder["kind"], Day>> {
  try {
    return JSON.parse(localStorage.getItem(DISMISS_KEY) ?? "{}") as Partial<Record<Reminder["kind"], Day>>;
  } catch {
    return {};
  }
}

function isSnoozed(kind: Reminder["kind"], at: Day | undefined, today: Day): boolean {
  if (!at) return false;
  return kind === "balance" ? monthOf(at) === monthOf(today) : daysBetween(at, today) < GOLD_SNOOZE_DAYS;
}

/** Bakiye girişi ve altın fiyatı hatırlatmaları. Gerekmiyorsa çizilmez. */
export function Reminders({ today }: { today: Day }) {
  const view = useAssets();
  const ledger = useLedger();
  const sheets = useAssetSheets();
  const [dismissed, setDismissed] = useState(readDismissed);
  if (!view || !ledger) return null;

  const hasAccountActivity =
    ledger.snapshots.some((s) => s.accountId === PROFIT_ACCOUNT_ID) || ledger.movements.some((m) => m.type !== "transfer" && m.accountId === PROFIT_ACCOUNT_ID);
  const list = reminders({
    today,
    hasAccountActivity,
    lastSnapshot: view.account.lastSnapshot?.date ?? null,
    goldGrams: view.gold.position.grams,
    lastGoldPrice: view.gold.price?.date ?? null,
  }).filter((r) => !isSnoozed(r.kind, dismissed[r.kind], today));
  if (list.length === 0) return null;

  const dismiss = (kind: Reminder["kind"]) => {
    const next = { ...dismissed, [kind]: today };
    setDismissed(next);
    try {
      localStorage.setItem(DISMISS_KEY, JSON.stringify(next));
    } catch {
      // Gizli sekme vb.: yalnızca bu oturumda gizlenir.
    }
  };

  return (
    <Card className="flex flex-col px-[18px] py-1.5" aria-label="Hatırlatmalar">
      {list.map((r) => {
        const balance = r.kind === "balance";
        const text = balance
          ? r.lastDate
            ? `Son bakiye girişi ${shortDate(r.lastDate, today)} (${r.days} gün önce). Kâr payın güncel kalsın diye bakiyeni gir.`
            : "Kâr payını görmek için hesaptaki bakiyeni gir."
          : r.lastDate
            ? `Altın fiyatı ${r.days} gün önce girildi. Altının değeri güncel kalsın diye fiyatı gir.`
            : "Altının değeri için gram fiyatını gir.";
        return (
          <div key={r.kind} className="flex items-center gap-3 border-b border-line-soft py-2.5 last:border-0">
            <IconTile size={38}>{balance ? <BankIcon size={18} /> : <GoldIcon size={18} />}</IconTile>
            <button
              type="button"
              onClick={() => (balance ? sheets.openBalance() : sheets.openGold("price"))}
              className="flex min-w-0 flex-1 items-center gap-2 text-left"
            >
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-body font-bold">{balance ? "Bakiye gir" : "Altın fiyatı gir"}</span>
                <span className="text-label leading-snug text-muted">{text}</span>
              </span>
              <ChevronRightIcon size={15} className="flex-none text-muted" />
            </button>
            <button
              type="button"
              onClick={() => dismiss(r.kind)}
              aria-label={balance ? "Bakiye hatırlatmasını bu ay gizle" : "Altın fiyatı hatırlatmasını 7 gün gizle"}
              className="-mr-2 flex size-11 flex-none items-center justify-center rounded-[14px] text-faint"
            >
              <CloseIcon size={15} />
            </button>
          </div>
        );
      })}
    </Card>
  );
}
