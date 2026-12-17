import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { RepoError, repo } from "../../db";
import { useCategories, useExpensesBetween, useRecurring } from "../../db/queries";
import { firstDayOfMonth, lastDayOfMonth, monthOf } from "../../domain/dates";
import { monthName } from "../../domain/format";
import { monthStatus, pendingOccurrences, type MonthStatus } from "../../domain/recurring";
import type { Recurring } from "../../domain/schemas";
import { fold } from "../../domain/search";
import { ConfirmSheet } from "../../ui/ConfirmSheet";
import { CalendarIcon, ChevronRightIcon, PlusIcon } from "../../ui/icons";
import { useMoney } from "../../ui/privacy";
import { BackHeader, ChoiceChip, PrimaryButton, ProgressBar, cx } from "../../ui/primitives";
import { toast } from "../../ui/Toast";
import { undoable } from "../../ui/undoable";
import { useToday } from "../../ui/useToday";
import { DateBadge, presetFor, StatusChip, statusText, SUGGESTIONS, type Preset } from "./parts";
import { RecurringSheet } from "./RecurringSheet";

// Önce işlem isteyenler, sonra sırası gelenler, en sonda bu ay bitenler.
const ORDER: Record<MonthStatus["kind"], number> = { pending: 0, upcoming: 1, paid: 2, skipped: 3 };

export function RecurringPage() {
  const list = useRecurring();
  const categories = useCategories();
  const money = useMoney();
  const today = useToday();
  const month = monthOf(today);
  const monthExpenses = useExpensesBetween(firstDayOfMonth(month), lastDayOfMonth(month));
  const [editing, setEditing] = useState<Recurring | Preset | null>(null);
  const [deleting, setDeleting] = useState<Recurring | null>(null);
  const catById = new Map((categories ?? []).map((c) => [c.id, c]));

  const paid = new Map<string, number>();
  for (const e of monthExpenses ?? []) if (e.recurringId) paid.set(e.recurringId, (paid.get(e.recurringId) ?? 0) + e.amount);

  const rows = (list ?? [])
    .map((r) => ({ r, s: monthStatus(r, today, paid) }))
    .sort((a, b) => ORDER[a.s.kind] - ORDER[b.s.kind] || (a.s.date < b.s.date ? -1 : a.s.date > b.s.date ? 1 : 0));

  // Bu ayın tablosu: bu ay başlamış ödemeler; atlanan sayılmaz, ödenen gerçek tutarıyla.
  const thisMonth = rows.filter(({ r }) => r.startMonth <= month);
  const paidSum = thisMonth.reduce((s, { s: st }) => s + (st.kind === "paid" ? st.amount : 0), 0);
  const dueSum = thisMonth.reduce((s, { r, s: st }) => s + (st.kind === "paid" ? st.amount : st.kind === "skipped" ? 0 : r.amount), 0);
  const next = rows.flatMap(({ r, s }) => (s.kind === "upcoming" ? [{ r, s }] : []))[0];
  const pendingCount = rows.filter(({ s }) => s.kind === "pending").length;

  const taken = new Set((list ?? []).map((r) => fold(r.name)));
  const suggestions = SUGGESTIONS.filter((s) => !taken.has(fold(s.name)));

  async function confirm(r: Recurring) {
    const occ = pendingOccurrences(r, today)[0];
    if (!occ) return;
    try {
      await undoable(() => repo.confirmRecurring(r.id, occ.month), `${r.name} eklendi`, "success");
    } catch (e) {
      toast(e instanceof RepoError ? e.message : "Eklenemedi", "error");
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    const id = deleting.id;
    await undoable(() => repo.deleteRecurring(id), "Düzenli ödeme silindi", "remove");
    setDeleting(null);
    setEditing(null);
  }

  const openPreset = (name: string) => setEditing(presetFor(name, categories ?? []));

  return (
    <div className="flex flex-col gap-4">
      <BackHeader title="Düzenli ödemeler" back="/harcamalar" />

      {list !== undefined && rows.length === 0 ? (
        <section className="flex flex-col items-center gap-3 rounded-card bg-surface px-6 pt-7 pb-6 text-center shadow-soft">
          <span className="flex h-14 w-14 items-center justify-center rounded-[18px] bg-accent-soft text-accent">
            <CalendarIcon size={26} />
          </span>
          <h2 className="text-[17px] font-bold">Her ay ödediklerini bir kez gir</h2>
          <p className="text-[13px] leading-normal font-medium text-muted">
            Kira, fatura, abonelik… Ödeme günü gelince harcama olarak eklenir; istersen önce sana sorar. Gelecek ayların yükünü de
            buradan görürsün.
          </p>
          <div className="mt-1 flex flex-wrap justify-center gap-2">
            {SUGGESTIONS.slice(0, 8).map((s) => (
              <ChoiceChip key={s.name} selected={false} onClick={() => openPreset(s.name)}>
                + {s.name}
              </ChoiceChip>
            ))}
          </div>
        </section>
      ) : (
        rows.length > 0 && (
          <section
            aria-label="Bu ayın özeti"
            className="flex flex-col gap-3 rounded-card-lg bg-[linear-gradient(140deg,#7A5CFF_0%,#5532EE_100%)] p-5 text-white shadow-soft"
          >
            <div className="flex items-center justify-between">
              <span className="text-label font-semibold text-white/75">{monthName(month)} toplamı</span>
              <span className="rounded-full bg-white/15 px-2.5 py-1 text-[11.5px] font-bold">{thisMonth.length} ödeme</span>
            </div>
            <span className="text-[34px] leading-none font-extrabold tracking-[-0.03em]">{money.tl(dueSum)}</span>
            <ProgressBar ratio={dueSum ? paidSum / dueSum : 0} tone="white" label="Bu ay ödenen" />
            <div className="flex justify-between text-label font-semibold">
              <span>{money.tl(paidSum)} ödendi</span>
              <span className="text-white/75">{money.tl(Math.max(0, dueSum - paidSum))} kaldı</span>
            </div>
            {(next || pendingCount > 0) && (
              <div className="flex items-center gap-2 rounded-[16px] bg-white/12 px-3.5 py-2.5 text-[13px] font-semibold">
                {pendingCount > 0 ? (
                  <span>
                    {pendingCount} ödeme onayını bekliyor
                  </span>
                ) : (
                  next && (
                    <>
                      <span className="min-w-0 flex-1 truncate">
                        Sıradaki: {next.r.name} ·{" "}
                        {next.s.daysLeft <= 1 ? "yarın" : `${next.s.daysLeft} gün sonra`}
                      </span>
                      <span className="font-bold">{money.tl(next.r.amount)}</span>
                    </>
                  )
                )}
              </div>
            )}
          </section>
        )
      )}

      <Link to="/harcamalar/gelecek" className="flex min-h-[60px] items-center gap-3 rounded-card bg-surface px-[18px] shadow-soft">
        <span className="flex min-w-0 flex-1 flex-col gap-px">
          <span className="text-[15px] font-bold">Gelecek aylar</span>
          <span className="truncate text-label text-muted">Düzenli ödemeler ve taksitler, ay ay</span>
        </span>
        <ChevronRightIcon size={16} />
      </Link>

      {rows.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="px-1 text-[15px] font-bold">Ödemeler</h2>
          <ul className="flex flex-col rounded-card bg-surface px-3.5 py-1 shadow-soft">
            {rows.map(({ r, s }) => {
              const cat = catById.get(r.categoryId);
              return (
                <li key={r.id} className="flex items-center gap-2 border-b border-line-soft last:border-0">
                  <button type="button" onClick={() => setEditing(r)} className="flex min-h-[70px] min-w-0 flex-1 items-center gap-3 text-left">
                    <DateBadge date={s.date} kind={s.kind} />
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="truncate text-body font-semibold">{r.name}</span>
                      <span className={cx("truncate text-label", s.kind === "pending" ? "font-semibold text-[#7A4B00]" : "text-muted")}>
                        {s.kind === "pending" ? statusText(s) : `${cat?.name ?? "Kategori yok"}${r.auto ? " · Otomatik" : ""}`}
                      </span>
                    </span>
                    <span className="flex flex-none flex-col items-end gap-1">
                      <span className="text-body font-bold">{money.tl(s.kind === "paid" ? s.amount : r.amount)}</span>
                      {s.kind !== "pending" && <StatusChip status={s} />}
                    </span>
                  </button>
                  {s.kind === "pending" && (
                    <button
                      type="button"
                      onClick={() => void confirm(r)}
                      aria-label={`${r.name} ekle (${statusText(s).toLocaleLowerCase("tr")})`}
                      className="flex h-9 flex-none items-center rounded-full bg-ink px-4 text-[13px] font-bold text-white"
                    >
                      Ekle
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {rows.length > 0 && suggestions.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="px-1 text-label font-semibold text-muted">Hızlı ekle</h2>
          <div className="flex flex-wrap gap-2">
            {suggestions.slice(0, 6).map((s) => (
              <ChoiceChip key={s.name} selected={false} onClick={() => openPreset(s.name)}>
                + {s.name}
              </ChoiceChip>
            ))}
          </div>
        </section>
      )}

      <div className="sticky bottom-[calc(16px+env(safe-area-inset-bottom))]">
        <PrimaryButton onClick={() => setEditing({ name: "" })}>
          <PlusIcon size={18} />
          Yeni düzenli ödeme
        </PrimaryButton>
      </div>

      <RecurringSheet
        open={editing !== null && deleting === null}
        recurring={editing && "id" in editing ? editing : null}
        preset={editing && !("id" in editing) ? editing : null}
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
