import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { PROFIT_ACCOUNT_ID } from "../../db";
import { useCategories, useExpensesBetween, useLedger, useRecurring } from "../../db/queries";
import { periodOf, periodRange } from "../../domain/cycle";
import { addDays, addMonths, daysBetween, monthOf, type Day } from "../../domain/dates";
import { shortDate } from "../../domain/format";
import { installmentLabel } from "../../domain/installments";
import { reminders, type Reminder } from "../../domain/reminders";
import type { Category } from "../../domain/schemas";
import { upcomingPeriods, type UpcomingItem } from "../../domain/upcoming";
import { CategoryIcon } from "../../ui/categoryIcons";
import { useCutoff } from "../../ui/cycle";
import { BankIcon, ChevronRightIcon, CloseIcon, GoldIcon } from "../../ui/icons";
import { useMoney } from "../../ui/privacy";
import { Card, IconTile } from "../../ui/primitives";
import { useAssetSheets } from "../assets/AssetSheets";
import { useAssets } from "../assets/parts";

/** "Yarın", "3 gün sonra". */
function untilText(day: Day, today: Day): string {
  const n = daysBetween(today, day);
  return n <= 0 ? "Bugün" : n === 1 ? "Yarın" : `${n} gün sonra`;
}

/** Düzenli ödemeler ve ileri tarihli harcamalar, bu ve gelecek dönem. */
function useUpcoming(today: Day) {
  const cutoff = useCutoff();
  const period = periodOf(today, cutoff);
  const future = useExpensesBetween(addDays(today, 1), periodRange(addMonths(period, 1), cutoff).to);
  const recurring = useRecurring();
  const categories = useCategories();
  const upcoming = recurring && future ? upcomingPeriods(recurring, future, today, cutoff, 2) : undefined;
  return { upcoming, categories };
}

const UPCOMING_DAYS = 7;
const UPCOMING_SHOWN = 4;

/** Önümüzdeki 7 günde çıkacak düzenli ödemeler ve taksitler. Onay bekleyenler "Bekleyen ödemeler"de. */
export function UpcomingWeek({ today }: { today: Day }) {
  const money = useMoney();
  const { upcoming, categories } = useUpcoming(today);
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
  const title = item.kind === "recurring" ? item.name : item.title || cat?.name || "Harcama";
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
