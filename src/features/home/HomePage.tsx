import { Link } from "@tanstack/react-router";
import { useMemo } from "react";
import { useCategories, useExpensesBetween, useLedger, useRecentExpenses } from "../../db/queries";
import { addMonths, firstDayOfMonth, toEpochDay } from "../../domain/dates";
import { budgetRatio, monthlyBudget, monthToDate } from "../../domain/expenses";
import { greeting, monthFrom, percentWithSuffix, relativeDay } from "../../domain/format";
import { CategoryIcon } from "../../ui/categoryIcons";
import { ChevronRightIcon, EyeIcon, EyeOffIcon } from "../../ui/icons";
import { usePrivacy, useMoney } from "../../ui/privacy";
import { useProfileName } from "../../ui/profile";
import { Card, EmptyNote, IconTile, ProgressBar } from "../../ui/primitives";
import { useToday } from "../../ui/useToday";
import { useAssetSheets } from "../assets/AssetSheets";
import { useAssets } from "../assets/parts";
import { useQuickAdd } from "../quick-add/QuickAdd";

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
  const money = useMoney();
  const privacy = usePrivacy();
  const name = useProfileName();
  const view = useAssets();
  const ledger = useLedger();
  const categories = useCategories();
  const recent = useRecentExpenses(2);
  const { openNew, openEdit } = useQuickAdd();
  const sheets = useAssetSheets();
  const expenses = useExpensesBetween(firstDayOfMonth(addMonths(today.slice(0, 7), -1)), today);

  const catById = useMemo(() => new Map((categories ?? []).map((c) => [c.id, c])), [categories]);
  const mtd = monthToDate(expenses ?? [], today);
  const budget = monthlyBudget(categories ?? []);
  const ratio = budgetRatio(mtd.current, budget);

  const loading = view === undefined || ledger === undefined || recent === undefined;
  const firstRun =
    !loading && recent.length === 0 && ledger.snapshots.length === 0 && ledger.movements.length === 0 && ledger.goldTrades.length === 0;

  const profit = view?.account.month && view.account.annualRate !== null ? view.account.month.profit : null;
  const estimated = view?.account.estimate.status === "estimated";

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
          <time
            dateTime={today}
            aria-label={longDate(today)}
            className="flex h-9 items-center rounded-full bg-surface px-3.5 text-[13px] font-semibold text-ink shadow-[0_2px_8px_rgba(23,18,58,0.06)]"
          >
            {dayMonth(today)}
          </time>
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

      <section className="card-violet flex flex-col overflow-hidden rounded-card-lg" aria-label="Net varlık">
        <div className="flex flex-col gap-1.5 px-5 pt-[18px] pb-4">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-semibold">Net varlık</span>
            <button
              type="button"
              onClick={privacy.toggle}
              aria-label={privacy.hidden ? "Tutarları göster" : "Tutarları gizle"}
              aria-pressed={privacy.hidden}
              className="glass -mr-1 flex size-11 items-center justify-center rounded-full"
            >
              {privacy.hidden ? <EyeOffIcon size={18} /> : <EyeIcon size={18} />}
            </button>
          </div>
          <span className="text-[40px] leading-[1.02] font-extrabold tracking-[-0.03em]">{money.tl(view?.worth.total ?? 0)}</span>
          <span className="text-label font-semibold opacity-90">
            {profit !== null ? `${money.delta(profit, { decimals: 0 })} bu ay` : "Bakiyeni girince getirin burada görünür"}
            {estimated && " · ≈ bugün"}
          </span>
        </div>
        <Link
          to="/varliklar/ozet"
          className="flex h-12 items-center justify-between px-5 text-[13px] font-bold"
          style={{ background: "linear-gradient(180deg, rgba(140,104,248,.7), rgba(170,140,250,.85))" }}
        >
          Tüm varlıklarım
          <ChevronRightIcon size={14} />
        </Link>
      </section>

      <Link to="/harcamalar" search={{}} className="card-dark flex flex-col gap-3 rounded-[26px] p-5" aria-label="Bu ay harcama, harcamalara git">
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <span className="text-label opacity-75">Bu ay harcama</span>
            <span className="text-[30px] leading-none font-extrabold tracking-[-0.03em]">{money.tl(mtd.current)}</span>
          </div>
          {mtd.change !== null && (
            <span className="glass flex-none rounded-full px-2.5 py-1.5 text-label font-bold" title="Önceki ayın aynı günlerine göre">
              {monthFrom(mtd.prev)} {money.pct(mtd.change, { sign: "always" })}
            </span>
          )}
        </div>
        {budget !== null && ratio !== null ? (
          <>
            <ProgressBar ratio={ratio} tone="white" label="Bütçe kullanımı" />
            <span className="flex justify-between text-label opacity-80">
              <span>Bütçenin {money.mask(percentWithSuffix(ratio))}</span>
              <span>{money.tl(budget)}</span>
            </span>
          </>
        ) : (
          <span className="text-label opacity-75">{mtd.change !== null ? "Önceki ayın aynı günlerine göre" : "Bütçe belirlenmedi"}</span>
        )}
      </Link>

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
            {(recent ?? []).map((e) => {
              const cat = catById.get(e.categoryId);
              return (
                <li key={e.id} className="border-b border-line-soft last:border-0">
                  <button type="button" onClick={() => openEdit(e)} className="flex min-h-[60px] w-full items-center gap-3 text-left">
                    <IconTile size={40}>
                      <CategoryIcon icon={cat?.icon ?? "tag"} />
                    </IconTile>
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="truncate text-body">
                        {cat?.name ?? "Kategori"}
                        {e.note ? ` · ${e.note}` : ""}
                      </span>
                      <span className="truncate text-label text-muted">{relativeDay(e.date, today)}</span>
                    </span>
                    <span className="text-body font-bold">{money.hidden ? money.tl(e.amount) : money.tl(-e.amount)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </div>
  );
}
