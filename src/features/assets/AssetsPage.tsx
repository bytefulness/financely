import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { formatGrams } from "../../domain/money";
import { monthShort, shortDate } from "../../domain/format";
import { ArrowDownIcon, ArrowUpIcon, CashIcon, ChevronRightIcon, GoldIcon, PencilIcon, TransferIcon } from "../../ui/icons";
import { useMoney } from "../../ui/privacy";
import { Card, IconTile } from "../../ui/primitives";
import { useToday } from "../../ui/useToday";
import { PotsSection } from "../pots/PotsSection";
import { useAssetSheets } from "./AssetSheets";
import { Sparkline, useAssets } from "./parts";

function GlassAction({ label, icon, onClick }: { label: string; icon: ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex flex-col items-center gap-1.5 text-[11px] font-semibold text-white">
      <span className="glass flex h-[52px] w-full items-center justify-center rounded-[18px] shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_8px_16px_rgba(30,8,110,0.22)]">
        {icon}
      </span>
      {label}
    </button>
  );
}

/**
 * Hesaptaki paranın serbest / kumbaralarda ayrımı. Kumbaraya ekleyince toplam bakiye değişmez
 * (para hesapta kalır, kâr payı işler); değişen, serbest kısımdır: burada görünür olmalı.
 */
function SplitRow({ free, allocated }: { free: number; allocated: number }) {
  const money = useMoney();
  const total = free + allocated;
  return (
    <div className="glass flex flex-col gap-2.5 rounded-[18px] px-3.5 py-3">
      <div className="flex h-1.5 gap-[3px]" aria-hidden="true">
        {total > 0 ? (
          <>
            {free > 0 && <span className="rounded-full bg-white" style={{ flex: free }} />}
            {allocated > 0 && <span className="rounded-full bg-white/35" style={{ flex: allocated }} />}
          </>
        ) : (
          <span className="flex-1 rounded-full bg-white/25" />
        )}
      </div>
      <dl className="flex items-end justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <dt className="flex items-center gap-1.5 text-[11px] font-semibold opacity-85">
            <i className="size-2 rounded-full bg-white" aria-hidden="true" />
            Serbest
          </dt>
          <dd className="text-[17px] leading-tight font-extrabold tracking-[-0.01em]">{money.tl(free)}</dd>
        </div>
        <div className="flex flex-col items-end gap-0.5 text-right">
          <dt className="flex items-center gap-1.5 text-[11px] font-semibold opacity-85">
            <i className="size-2 rounded-full bg-white/40" aria-hidden="true" />
            Kumbaralarda
          </dt>
          <dd className="text-[15px] leading-tight font-bold opacity-90">{money.tl(allocated)}</dd>
        </div>
      </dl>
    </div>
  );
}

export function AssetsPage() {
  const view = useAssets();
  const money = useMoney();
  const today = useToday();
  const sheets = useAssetSheets();
  if (!view) return null;
  const { account, gold, cash } = view;

  const series = account.series;
  return (
    <div className="flex flex-col gap-4">
      <header className="flex h-11 items-center justify-between">
        <h1 className="text-[26px] font-bold tracking-[-0.02em]">Varlıklar</h1>
        <Link to="/varliklar/hesap" className="flex h-11 items-center gap-1.5 rounded-full border border-line bg-surface px-4 text-[13px] font-bold text-accent-ink">
          Hareketler
          <ChevronRightIcon size={14} />
        </Link>
      </header>

      <section className="card-violet flex flex-col gap-2 rounded-card-lg px-[18px] pt-[18px] pb-3" aria-label="Kâr payı hesabı">
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <Link to="/varliklar/hesap" className="flex items-center gap-1 text-[13px] font-semibold text-white">
              Kâr payı hesabı
              <ChevronRightIcon size={13} />
            </Link>
            <span className="text-[30px] leading-[1.05] font-extrabold tracking-[-0.03em]">
              {account.estimate.status === "estimated" && <span className="sr-only">tahmini </span>}
              {money.tl(account.balance)}
            </span>
            <span className="text-label opacity-90">
              {account.month && account.annualRate !== null
                ? `bu ay ≈ ${money.delta(account.month.profit, { decimals: 0 })} kâr payı`
                : account.hasSnapshot
                  ? "Oran için ikinci bakiye girişi gerekir"
                  : "Başlamak için bakiyeni gir"}
            </span>
          </div>
          {account.annualRate !== null && (
            <span className="glass flex-none rounded-full px-2.5 py-1.5 text-label font-bold">yıllık {money.pct(account.annualRate)}</span>
          )}
        </div>
        <Sparkline
          tone="white"
          area
          height={48}
          values={series.map((p) => p.value)}
          labels={series.map((p) => (p.label === "today" ? "Bugün" : monthShort(p.label)))}
          label={series.length > 1 ? `Bakiye son ${series.length - 1} ayda ${money.tl(series[0]!.value)} → ${money.tl(series.at(-1)!.value)}` : "Bakiye geçmişi henüz yok"}
          format={(v) => money.tl(Math.round(v))}
        />
        {view.pots.length > 0 && <SplitRow free={Math.max(0, view.unallocated)} allocated={view.allocated} />}
        <div className="mt-0.5 grid grid-cols-4 gap-2.5">
          <GlassAction label="Yatır" icon={<ArrowUpIcon size={20} />} onClick={() => sheets.openMovement("deposit")} />
          <GlassAction label="Çek" icon={<ArrowDownIcon size={20} />} onClick={() => sheets.openMovement("withdraw")} />
          <GlassAction label="Altın" icon={<TransferIcon size={20} />} onClick={() => sheets.openMovement("transfer")} />
          <GlassAction label="Bakiye gir" icon={<PencilIcon size={20} />} onClick={sheets.openBalance} />
        </div>
      </section>

      <PotsSection view={view} />

      <Card className="flex items-center gap-3.5 px-4 py-3.5">
        <IconTile size={44}>
          <GoldIcon size={20} />
        </IconTile>
        <button type="button" onClick={() => sheets.openGold("buy")} className="flex min-w-0 flex-1 flex-col gap-0.5 text-left">
          <span className="text-body font-bold">Altın · {money.hidden ? "•• g" : formatGrams(gold.position.grams)}</span>
          <span className="text-label text-muted">
            {gold.price ? `Gram ${money.tl(gold.price.pricePerGram)} · ${shortDate(gold.price.date, today)}` : gold.valuedAtCost ? "Fiyat girilmedi · maliyetten" : "Fiyat girilmedi"}
          </span>
        </button>
        <div className="flex flex-col items-end gap-1">
          <span className="text-[15px] font-extrabold">{money.tl(gold.value)}</span>
          <button type="button" onClick={() => sheets.openGold("price")} className="h-8 rounded-full bg-accent-soft px-2.5 text-label font-bold text-accent-ink">
            Fiyat gir
          </button>
        </div>
      </Card>

      <Card className="flex items-center gap-3.5 px-4 py-3.5">
        <IconTile size={44}>
          <CashIcon size={20} />
        </IconTile>
        <button type="button" onClick={sheets.openCash} className="flex min-w-0 flex-1 flex-col gap-0.5 text-left">
          <span className="text-body font-bold">Cüzdan</span>
          <span className="text-label text-muted">{cash.lastCount ? `Son sayım ${shortDate(cash.lastCount.date, today)}` : "Nakit · henüz sayılmadı"}</span>
        </button>
        <div className="flex flex-col items-end gap-1">
          <span className="text-[15px] font-extrabold">{money.tl(cash.balance)}</span>
          <button type="button" onClick={sheets.openCash} className="h-8 rounded-full bg-accent-soft px-2.5 text-label font-bold text-accent-ink">
            Say
          </button>
        </div>
      </Card>
    </div>
  );
}
