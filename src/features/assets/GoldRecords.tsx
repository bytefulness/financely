import { useState } from "react";
import { repo } from "../../db";
import { useLedger } from "../../db/queries";
import { shortDate } from "../../domain/format";
import { formatGrams } from "../../domain/money";
import { ConfirmSheet } from "../../ui/ConfirmSheet";
import { TrashIcon } from "../../ui/icons";
import { useMoney } from "../../ui/privacy";
import { Card, EmptyNote } from "../../ui/primitives";
import { toast } from "../../ui/Toast";
import { undoable } from "../../ui/undoable";
import { useToday } from "../../ui/useToday";
import { errorText } from "./AssetSheets";

type Row = { id: string; date: string; kind: "buy" | "sell" | "price"; title: string; sub: string; value: string; movementId: string | null };

const SHOWN = 8;

/** Altın alım/satım ve gram fiyatı girişleri; her biri silinebilir. Aktarıma bağlı işlem aktarımla birlikte silinir. */
export function GoldRecords() {
  const ledger = useLedger();
  const money = useMoney();
  const today = useToday();
  const [all, setAll] = useState(false);
  const [linked, setLinked] = useState<Row | null>(null);
  if (!ledger) return null;

  const rows: Row[] = [
    ...ledger.goldTrades.map((t) => ({
      id: t.id,
      date: t.date,
      kind: t.grams > 0 ? ("buy" as const) : ("sell" as const),
      title: t.movementId ? (t.grams > 0 ? "Hesaptan altına aktarım" : "Altından hesaba aktarım") : t.grams > 0 ? "Altın alım" : "Altın satış",
      sub: `${formatGrams(Math.abs(t.grams))} × ${money.tl(t.pricePerGram)}`,
      value: `${t.grams > 0 ? "+" : "−"}${formatGrams(Math.abs(t.grams))}`,
      movementId: t.movementId,
    })),
    ...ledger.goldPrices.map((p) => ({
      id: p.id,
      date: p.date,
      kind: "price" as const,
      title: "Gram fiyatı",
      sub: "",
      value: money.tl(p.pricePerGram),
      movementId: null,
    })),
  ].sort((a, b) => (a.date === b.date ? (a.kind === "price" ? 1 : -1) : a.date < b.date ? 1 : -1));
  const shown = all ? rows : rows.slice(0, SHOWN);

  async function run(fn: () => Promise<unknown>, text: string) {
    try {
      await undoable(fn, text, "remove");
    } catch (e) {
      const msg = errorText(e);
      toast(msg === "Kaydedilemedi." ? "Silinemedi." : msg, "error");
    }
  }

  function remove(r: Row) {
    if (r.movementId) return setLinked(r);
    if (r.kind === "price") void run(() => repo.deleteGoldPrice(r.id), "Fiyat girişi silindi");
    else void run(() => repo.deleteGoldTrade(r.id), "Altın işlemi silindi");
  }

  return (
    <Card className="flex flex-col px-4 pt-3.5 pb-1.5" aria-labelledby="gold-records">
      <h2 id="gold-records" className="text-[15px] font-bold">
        Altın kayıtları
      </h2>
      {rows.length === 0 && <EmptyNote>Henüz altın işlemi ya da fiyat girişi yok.</EmptyNote>}
      <ul>
        {shown.map((r) => (
          <li key={r.id} className="flex min-h-[56px] items-center gap-2 border-b border-line-soft last:border-0">
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="truncate text-body">{r.title}</span>
              <span className="truncate text-label text-muted">
                {shortDate(r.date, today)}
                {r.sub && ` · ${r.sub}`}
              </span>
            </span>
            <span className={r.kind === "price" ? "text-body font-semibold text-muted" : r.kind === "buy" ? "text-body font-bold text-accent-ink" : "text-body font-bold text-negative"}>
              {r.value}
            </span>
            <button
              type="button"
              onClick={() => remove(r)}
              aria-label={`${shortDate(r.date, today)} ${r.title} kaydını sil`}
              className="-mr-2 flex size-11 flex-none items-center justify-center rounded-[14px] text-faint"
            >
              <TrashIcon size={16} />
            </button>
          </li>
        ))}
      </ul>
      {rows.length > SHOWN && (
        <button type="button" onClick={() => setAll((v) => !v)} className="h-11 text-[13px] font-bold text-accent-ink">
          {all ? "Daha az göster" : `Tümünü göster (${rows.length})`}
        </button>
      )}
      <ConfirmSheet
        open={linked !== null}
        title="Aktarım silinsin mi?"
        confirmLabel="Sil"
        onConfirm={() => {
          const r = linked!;
          setLinked(null);
          void run(() => repo.deleteMovement(r.movementId!), "Aktarım silindi");
        }}
        onClose={() => setLinked(null)}
      >
        Bu altın işlemi bir hesap aktarımına bağlı. Hesaptaki aktarım ve altın işlemi birlikte silinir.
      </ConfirmSheet>
    </Card>
  );
}
