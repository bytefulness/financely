import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { RepoError, repo } from "../../db";
import { useCategories, useRecurring } from "../../db/queries";
import { relativeDay } from "../../domain/format";
import { formatTL, parseTL } from "../../domain/money";
import { allPending, type Occurrence } from "../../domain/recurring";
import type { Recurring } from "../../domain/schemas";
import { CategoryIcon } from "../../ui/categoryIcons";
import { useMoney } from "../../ui/privacy";
import { Card, ErrorText, FieldLabel, IconTile, PrimaryButton } from "../../ui/primitives";
import { Sheet } from "../../ui/Sheet";
import { toast } from "../../ui/Toast";
import { undoable } from "../../ui/undoable";

type Item = Occurrence & { recurring: Recurring };

/** Vadesi gelmiş, onay bekleyen düzenli ödemeler. Hiç yoksa çizilmez. */
export function PendingPayments({ today }: { today: string }) {
  const list = useRecurring();
  const categories = useCategories();
  const money = useMoney();
  const [open, setOpen] = useState<Item | null>(null);
  const catById = new Map((categories ?? []).map((c) => [c.id, c]));
  // Otomatik olanlar kökte ekleniyor; burada yalnızca onay isteyenler.
  const items = allPending((list ?? []).filter((r) => !r.auto), today);
  if (items.length === 0) return null;

  async function confirm(item: Item, amount?: number) {
    try {
      await undoable(() => repo.confirmRecurring(item.recurring.id, item.month, amount), `${item.recurring.name} eklendi`, "success");
      setOpen(null);
    } catch (e) {
      toast(e instanceof RepoError ? e.message : "Eklenemedi", "error");
    }
  }

  async function skip(item: Item) {
    try {
      await undoable(() => repo.skipRecurring(item.recurring.id, item.month), `${item.recurring.name} bu ay atlandı`);
      setOpen(null);
    } catch (e) {
      toast(e instanceof RepoError ? e.message : "Atlanamadı", "error");
    }
  }

  return (
    <Card className="flex flex-col px-[18px] pt-3 pb-1.5">
      <div className="flex items-center justify-between">
        <h2 className="text-[15px] font-bold">
          Bekleyen ödemeler <span className="text-muted">· {items.length}</span>
        </h2>
        <Link to="/harcamalar/duzenli" className="flex min-h-11 items-center text-[13px] font-semibold text-accent-ink">
          Düzenle
        </Link>
      </div>
      <ul>
        {items.map((item) => {
          const r = item.recurring;
          const cat = catById.get(r.categoryId);
          return (
            <li key={`${r.id}:${item.month}`} className="flex min-h-[60px] items-center gap-2 border-b border-line-soft last:border-0">
              <button
                type="button"
                onClick={() => setOpen(item)}
                aria-label={`${r.name}, ${relativeDay(item.date, today)}, ${money.tl(r.amount)}. Tutarı değiştir ya da atla.`}
                className="flex min-w-0 flex-1 items-center gap-3 text-left"
              >
                <IconTile size={40}>
                  <CategoryIcon icon={cat?.icon ?? "tag"} />
                </IconTile>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="truncate text-body">{r.name}</span>
                  <span className="truncate text-label text-muted">
                    {relativeDay(item.date, today)} · {money.tl(r.amount)}
                  </span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => void confirm(item)}
                aria-label={`${r.name} ekle`}
                className="h-9 flex-none rounded-full bg-ink px-4 text-[13px] font-bold text-white"
              >
                Ekle
              </button>
            </li>
          );
        })}
      </ul>
      <Sheet open={open !== null} onClose={() => setOpen(null)} title={open?.recurring.name ?? ""}>
        {open && <ConfirmForm key={`${open.recurring.id}:${open.month}`} item={open} today={today} onConfirm={confirm} onSkip={skip} />}
      </Sheet>
    </Card>
  );
}

function ConfirmForm({
  item,
  today,
  onConfirm,
  onSkip,
}: {
  item: Item;
  today: string;
  onConfirm: (item: Item, amount: number) => Promise<void>;
  onSkip: (item: Item) => Promise<void>;
}) {
  const [amount, setAmount] = useState(formatTL(item.recurring.amount).slice(1));
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setError(null), [amount]);

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const k = parseTL(amount);
        if (k === null || k <= 0) return setError("Tutarı ₺850 ya da 850 gibi yaz.");
        void onConfirm(item, k);
      }}
    >
      <p className="text-body text-muted">
        {relativeDay(item.date, today)} tarihli ödeme. Fatura gibi tutarı değişiyorsa bu ay için düzelt.
      </p>
      <div className="flex flex-col gap-1.5">
        <FieldLabel htmlFor="pending-amount">Bu ayki tutar</FieldLabel>
        <span className="flex h-12 items-center gap-1.5 rounded-[16px] border border-line px-4 focus-within:border-accent">
          <span className="text-[17px] font-bold text-[#9A97AE]">₺</span>
          <input
            id="pending-amount"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="min-w-0 flex-1 bg-transparent text-[16px] font-semibold outline-none"
          />
        </span>
      </div>
      <ErrorText>{error}</ErrorText>
      <PrimaryButton type="submit">Harcama olarak ekle</PrimaryButton>
      <button type="button" onClick={() => void onSkip(item)} className="-mt-1 h-11 text-[14px] font-bold text-accent-ink">
        Bu ay atla
      </button>
    </form>
  );
}
