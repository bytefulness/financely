import { useState } from "react";
import { repo } from "../../db";
import { useCategories, useRecurring } from "../../db/queries";
import { shortDate } from "../../domain/format";
import { monthlyTotal, nextOccurrence, pendingOccurrences } from "../../domain/recurring";
import type { Recurring } from "../../domain/schemas";
import { CategoryIcon } from "../../ui/categoryIcons";
import { ConfirmSheet } from "../../ui/ConfirmSheet";
import { PlusIcon } from "../../ui/icons";
import { useMoney } from "../../ui/privacy";
import { BackHeader, EmptyNote, IconTile, PrimaryButton } from "../../ui/primitives";
import { undoable } from "../../ui/undoable";
import { useToday } from "../../ui/useToday";
import { RecurringSheet } from "./RecurringSheet";

export function RecurringPage() {
  const list = useRecurring();
  const categories = useCategories();
  const money = useMoney();
  const today = useToday();
  const [editing, setEditing] = useState<Recurring | "new" | null>(null);
  const [deleting, setDeleting] = useState<Recurring | null>(null);
  const catById = new Map((categories ?? []).map((c) => [c.id, c]));
  const rows = list ?? [];

  async function confirmDelete() {
    if (!deleting) return;
    const id = deleting.id;
    await undoable(() => repo.deleteRecurring(id), "Düzenli ödeme silindi", "remove");
    setDeleting(null);
    setEditing(null);
  }

  function status(r: Recurring): string {
    const pending = pendingOccurrences(r, today);
    if (pending.length > 0) return pending.length > 1 ? `${pending.length} ay onay bekliyor` : `${shortDate(pending[0]!.date)} · onay bekliyor`;
    return `Sıradaki ${shortDate(nextOccurrence(r).date)}${r.auto ? " · otomatik" : ""}`;
  }

  return (
    <div className="flex flex-col gap-4">
      <BackHeader title="Düzenli ödemeler" back="/harcamalar" />
      <p className="text-[13px] leading-normal font-medium text-muted">
        Kira, abonelik, fatura… Ödeme günü gelince harcama olarak eklenir; istersen ana ekranda onaylarsın.
      </p>

      {rows.length > 0 && (
        <div className="flex items-baseline justify-between px-1">
          <span className="text-label font-semibold text-muted">Aylık toplam</span>
          <span className="text-[20px] font-extrabold tracking-[-0.02em]">{money.tl(monthlyTotal(rows))}</span>
        </div>
      )}

      <ul className="flex flex-col rounded-card bg-surface px-3.5 py-1.5 shadow-soft">
        {list !== undefined && rows.length === 0 && (
          <li className="py-3">
            <EmptyNote>Henüz düzenli ödeme yok.</EmptyNote>
          </li>
        )}
        {rows.map((r) => {
          const cat = catById.get(r.categoryId);
          return (
            <li key={r.id} className="border-b border-line-soft last:border-0">
              <button type="button" onClick={() => setEditing(r)} className="flex min-h-[62px] w-full items-center gap-3 text-left">
                <IconTile size={38}>
                  <CategoryIcon icon={cat?.icon ?? "tag"} size={18} />
                </IconTile>
                <span className="flex min-w-0 flex-1 flex-col gap-px">
                  <span className="truncate text-body">{r.name}</span>
                  <span className="truncate text-label text-muted">
                    {status(r)}
                  </span>
                </span>
                <span className="text-body font-bold">{money.tl(r.amount)}</span>
              </button>
            </li>
          );
        })}
      </ul>

      <div className="sticky bottom-[calc(16px+env(safe-area-inset-bottom))]">
        <PrimaryButton onClick={() => setEditing("new")}>
          <PlusIcon size={18} />
          Yeni düzenli ödeme
        </PrimaryButton>
      </div>

      <RecurringSheet
        open={editing !== null && deleting === null}
        recurring={editing === "new" ? null : editing}
        onClose={() => setEditing(null)}
        onDelete={setDeleting}
      />
      <ConfirmSheet
        open={deleting !== null}
        title={`${deleting?.name ?? ""} silinsin mi?`}
        confirmLabel="Sil"
        onConfirm={confirmDelete}
        onClose={() => setDeleting(null)}
      >
        Bundan sonra eklenmez; daha önce eklenen harcamalar kalır.
      </ConfirmSheet>
    </div>
  );
}
