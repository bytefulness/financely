import { Link } from "@tanstack/react-router";
import { addDays, monthOf } from "../../domain/dates";
import { monthShort, monthShortIn, shortDate } from "../../domain/format";
import { formatGrams, formatPercent } from "../../domain/money";
import { TARGET_ALLOCATION } from "../../domain/portfolio";
import { BankIcon, CashIcon, GoldIcon } from "../../ui/icons";
import { useMoney } from "../../ui/privacy";
import { BackHeader, Card, IconTile } from "../../ui/primitives";
import { useToday } from "../../ui/useToday";
import { useAssetSheets } from "./AssetSheets";
import { GoldRecords } from "./GoldRecords";
import { Sparkline, useAssets } from "./parts";

export function SummaryPage() {
  const view = useAssets();
  const money = useMoney();
  const today = useToday();
  const sheets = useAssetSheets();
  if (!view) return null;
  const { worth, account, gold, cash } = view;
  const goldShare = worth.share.gold;
  const profitShare = worth.share.profitShare;
  const cashShare = worth.share.cash;
  const ratePeriods = account.periods.filter((p) => p.annualRate !== null).slice(-4);
  const prevPeriod = ratePeriods.at(-2);

  return (
    <div className="flex flex-col gap-4">
      <BackHeader title="Varlıklarım" back="/" />

      <section className="card-violet flex flex-col gap-3.5 rounded-card-lg p-[18px]">
        <div className="flex flex-col gap-1">
          <span className="text-[13px] font-semibold">Net varlık</span>
          <span className="text-[36px] leading-[1.05] font-extrabold tracking-[-0.03em]">{money.tl(worth.total)}</span>
        </div>
        <div className="flex flex-col gap-2">
          <div
            className="relative flex h-2.5 gap-[3px]"
            role="img"
            aria-label={`Dağılım: kâr payı ${formatPercent(profitShare, { digits: 0 })}, altın ${formatPercent(goldShare, { digits: 0 })}${cashShare > 0 ? `, nakit ${formatPercent(cashShare, { digits: 0 })}` : ""}, altın hedefi %35`}
          >
            {worth.total > 0 ? (
              <>
                {profitShare > 0 && <div className="rounded-[5px] bg-white" style={{ flex: profitShare }} />}
                {goldShare > 0 && <div className="rounded-[5px] bg-gold" style={{ flex: goldShare }} />}
                {cashShare > 0 && <div className="rounded-[5px] bg-white/45" style={{ flex: cashShare }} />}
              </>
            ) : (
              <div className="flex-1 rounded-[5px] bg-white/25" />
            )}
            <div aria-hidden="true" className="absolute -top-[5px] h-5 w-0.5 rounded-[1px] bg-ink" style={{ left: `${(1 - TARGET_ALLOCATION.gold) * 100}%` }} />
          </div>
          <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-label">
            <span className="flex items-center gap-1.5">
              <i className="size-2 rounded-full bg-white" />
              Kâr payı {formatPercent(profitShare, { digits: 0 })}
            </span>
            {cashShare >= 0.005 && (
              <span className="flex items-center gap-1.5">
                <i className="size-2 rounded-full bg-white/45" />
                Nakit {formatPercent(cashShare, { digits: 0 })}
              </span>
            )}
            <span className="flex items-center gap-1.5">
              <i className="size-2 rounded-full bg-gold" />
              Altın {formatPercent(goldShare, { digits: 0 })} · hedef %35
            </span>
          </div>
        </div>
      </section>

      <Card className="flex flex-col px-[18px] py-1.5">
        <Link to="/varliklar/hesap" className="flex h-[68px] items-center gap-3 border-b border-line-soft">
          <IconTile size={42}>
            <BankIcon size={19} />
          </IconTile>
          <span className="flex flex-1 flex-col gap-0.5">
            <span className="text-body font-bold">Kâr payı hesabı</span>
            <span className="text-label text-muted">
              {account.lastSnapshot ? `Günlük kâr payı · ${shortDate(account.lastSnapshot.date, today)} girildi` : "Bakiye girilmedi"}
            </span>
          </span>
          <span className="text-[15px] font-extrabold">{money.tl(account.balance)}</span>
        </Link>
        <Link to="/varliklar" className="flex h-[68px] items-center gap-3">
          <IconTile size={42}>
            <GoldIcon size={19} />
          </IconTile>
          <span className="flex flex-1 flex-col gap-0.5">
            <span className="text-body font-bold">Altın</span>
            <span className="text-label text-muted">
              {money.hidden ? "••••" : gold.price ? `${formatGrams(gold.position.grams)} × ${money.tl(gold.price.pricePerGram)}` : formatGrams(gold.position.grams)}
            </span>
          </span>
          <span className="text-[15px] font-extrabold">{money.tl(gold.value)}</span>
        </Link>
        {!cash.empty && (
          <button type="button" onClick={sheets.openCash} className="flex h-[68px] items-center gap-3 border-t border-line-soft text-left">
            <IconTile size={42}>
              <CashIcon size={19} />
            </IconTile>
            <span className="flex flex-1 flex-col gap-0.5">
              <span className="text-body font-bold">Cüzdan</span>
              <span className="text-label text-muted">{cash.lastCount ? `Nakit · ${shortDate(cash.lastCount.date, today)} sayıldı` : "Nakit"}</span>
            </span>
            <span className="text-[15px] font-extrabold">{money.tl(cash.balance)}</span>
          </button>
        )}
      </Card>

      <h2 className="-mb-1 mt-1 text-[16px] font-bold">Kur ve oranlar</h2>
      <div className="grid grid-cols-2 gap-2.5">
        <Card as="div" className="flex flex-col gap-2 rounded-[22px] p-3.5">
          <span className="text-label font-semibold text-muted">Gram altın</span>
          <span className="text-[20px] font-extrabold">{gold.price ? money.tl(gold.price.pricePerGram) : "—"}</span>
          <Sparkline
            values={gold.priceSeries.map((p) => p.pricePerGram)}
            labels={gold.priceSeries.map((p) => shortDate(p.date, today))}
            label={gold.priceSeries.length > 1 ? `Gram altın son ${gold.priceSeries.length} girişte` : "Fiyat geçmişi yok"}
            format={(v) => money.tl(v)}
          />
          <div className="flex items-center justify-between gap-1">
            <span className="text-label font-bold text-accent-ink">{gold.monthChange !== null ? `${money.pct(gold.monthChange, { sign: "always" })} bu ay` : ""}</span>
            <button type="button" onClick={() => sheets.openGold("price")} className="h-8 rounded-full bg-accent-soft px-2.5 text-label font-bold text-accent-ink">
              Gir
            </button>
          </div>
        </Card>
        <Card as="div" className="flex flex-col gap-2 rounded-[22px] p-3.5">
          <span className="text-label font-semibold text-muted">Kâr payı oranı</span>
          <span className="text-[20px] font-extrabold">{account.annualRate !== null ? formatPercent(account.annualRate) : "—"}</span>
          <Sparkline
            dots
            values={ratePeriods.map((p) => p.annualRate!)}
            labels={ratePeriods.map((p) => monthShort(monthOf(p.end)))}
            label={ratePeriods.length > 1 ? `Yıllık oran son ${ratePeriods.length} dönemde` : "Oran geçmişi yok"}
            format={(v) => formatPercent(v)}
          />
          <div className="flex items-center justify-between gap-1">
            <span className="text-label font-bold text-muted">
              {prevPeriod ? `${monthShortIn(monthOf(addDays(prevPeriod.end, -1)))} ${formatPercent(prevPeriod.annualRate!)}` : ""}
            </span>
            <button type="button" onClick={sheets.openBalance} className="h-8 rounded-full bg-accent-soft px-2.5 text-label font-bold text-accent-ink">
              Gir
            </button>
          </div>
        </Card>
      </div>

      <p className="text-label leading-normal font-medium text-muted">
        Oran, girdiğin iki bakiye arasındaki gerçek büyümeden hesaplanır; yatırdığın tutarlar düşülür. Altın fiyatını sen girersin, bütün hesaplarda son girilen değer kullanılır.
      </p>

      <GoldRecords />
    </div>
  );
}
