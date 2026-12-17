import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { OTHER_CATEGORY_ID, repo } from "../../db";
import { useCategories } from "../../db/queries";
import type { Category } from "../../domain/schemas";
import { CategoryIcon } from "../../ui/categoryIcons";
import { ConfirmSheet } from "../../ui/ConfirmSheet";
import { GripIcon, PlusIcon, TrashIcon } from "../../ui/icons";
import { useMoney } from "../../ui/privacy";
import { BackHeader, IconTile, PrimaryButton, cx } from "../../ui/primitives";
import { toast } from "../../ui/Toast";
import { undoable } from "../../ui/undoable";
import { CategorySheet } from "./CategorySheet";

const ROW_H = 58;

function move<T>(list: T[], from: number, to: number): T[] {
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item!);
  return next;
}

export function CategoriesPage() {
  const all = useCategories();
  const money = useMoney();
  const active = (all ?? []).filter((c) => !c.archived);

  // Sürüklerken yerel sıra; bırakınca kaydedilir.
  const [order, setOrder] = useState<string[] | null>(null);
  const [drag, setDrag] = useState<{ id: string; startY: number; startIndex: number; dy: number } | null>(null);
  const [announce, setAnnounce] = useState("");
  const [editing, setEditing] = useState<Category | "new" | null>(null);
  const [deleting, setDeleting] = useState<Category | null>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const byId = new Map(active.map((c) => [c.id, c]));
  const ids = order ?? active.map((c) => c.id);
  const rows = ids.map((id) => byId.get(id)).filter((c): c is Category => Boolean(c));

  useEffect(() => {
    if (!drag) setOrder(null);
  }, [all, drag]);

  async function commit(next: string[], movedId?: string) {
    setOrder(next);
    try {
      await repo.reorderCategories(next);
      if (movedId) {
        const name = byId.get(movedId)?.name;
        setAnnounce(`${name} ${next.indexOf(movedId) + 1}. sıraya taşındı`);
      }
    } catch {
      toast("Sıralama kaydedilemedi", "error");
      setOrder(null);
    }
  }

  function onPointerDown(e: PointerEvent<HTMLButtonElement>, id: string) {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ id, startY: e.clientY, startIndex: ids.indexOf(id), dy: 0 });
    setOrder(ids);
  }

  function onPointerMove(e: PointerEvent<HTMLButtonElement>) {
    if (!drag || !order) return;
    const dy = e.clientY - drag.startY;
    const target = Math.max(0, Math.min(order.length - 1, drag.startIndex + Math.round(dy / ROW_H)));
    const current = order.indexOf(drag.id);
    if (target !== current) setOrder(move(order, current, target));
    setDrag({ ...drag, dy });
  }

  function onPointerUp() {
    if (!drag || !order) return;
    const moved = order.indexOf(drag.id) !== drag.startIndex;
    const final = order;
    setDrag(null);
    if (moved) void commit(final, drag.id);
  }

  function onHandleKey(e: KeyboardEvent<HTMLButtonElement>, id: string) {
    const i = ids.indexOf(id);
    const to = e.key === "ArrowUp" ? i - 1 : e.key === "ArrowDown" ? i + 1 : -1;
    if (to < 0 || to >= ids.length) return;
    e.preventDefault();
    void commit(move(ids, i, to), id);
  }

  async function confirmDelete() {
    if (!deleting) return;
    const id = deleting.id;
    await undoable(() => repo.deleteCategory(id), ({ movedExpenses }) => (movedExpenses ? `Kategori silindi · ${movedExpenses} harcama “Diğer”e taşındı` : "Kategori silindi"), "remove");
    setDeleting(null);
  }

  return (
    // Ekran boyu: kök kapsayıcının üst/alt boşlukları düşülür; liste kalan alanı doldurur.
    <div className="flex min-h-[calc(100dvh-max(24px,calc(env(safe-area-inset-top)+12px))-28px-env(safe-area-inset-bottom))] flex-col gap-4">
      <BackHeader title="Kategoriler" back="/harcamalar" right={<span className="text-label text-muted">{active.length} kategori</span>} />
      <p className="text-[13px] leading-normal font-medium text-muted">
        Sürükleyip sırala, bütçe koy. Silinen kategorinin harcamaları “Diğer”e taşınır.
      </p>

      <ul ref={listRef} className="flex flex-1 flex-col rounded-card bg-surface px-3.5 py-2 shadow-soft">
        {rows.map((c, i) => {
          const dragging = drag?.id === c.id;
          const offset = dragging ? drag.dy - (i - drag.startIndex) * ROW_H : 0;
          return (
            <li
              key={c.id}
              className={cx(
                "relative flex flex-none items-center gap-2.5 bg-surface",
                i < rows.length - 1 && "border-b border-line-soft",
                dragging && "z-10 rounded-[14px] shadow-nav",
              )}
              style={{ height: ROW_H, transform: dragging ? `translateY(${offset}px)` : undefined }}
            >
              <button
                type="button"
                aria-label={`${c.name} sırasını değiştir. Yukarı ya da aşağı ok tuşu.`}
                onPointerDown={(e) => onPointerDown(e, c.id)}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
                onKeyDown={(e) => onHandleKey(e, c.id)}
                className="flex h-11 w-7 flex-none cursor-grab touch-none items-center justify-center text-[#C4C1D4] active:cursor-grabbing"
              >
                <GripIcon />
              </button>
              <button type="button" onClick={() => setEditing(c)} className="flex min-w-0 flex-1 items-center gap-2.5 text-left">
                <IconTile size={36}>
                  <CategoryIcon icon={c.icon} size={17} />
                </IconTile>
                <span className="flex min-w-0 flex-1 flex-col gap-px">
                  <span className="truncate text-body">{c.name}</span>
                  <span className="text-label text-muted">
                    {c.monthlyBudget ? `Aylık bütçe ${money.tl(c.monthlyBudget)}` : "Bütçe yok"}
                  </span>
                </span>
              </button>
              {c.id !== OTHER_CATEGORY_ID ? (
                <button
                  type="button"
                  onClick={() => setDeleting(c)}
                  aria-label={`${c.name} kategorisini sil`}
                  className="flex size-11 flex-none items-center justify-center rounded-[14px] text-faint"
                >
                  <TrashIcon size={17} />
                </button>
              ) : (
                <span className="size-11 flex-none" aria-hidden="true" />
              )}
            </li>
          );
        })}
      </ul>
      <p aria-live="polite" className="sr-only">
        {announce}
      </p>

      <div className="sticky bottom-[calc(16px+env(safe-area-inset-bottom))]">
        <PrimaryButton onClick={() => setEditing("new")}>
          <PlusIcon size={18} />
          Yeni kategori
        </PrimaryButton>
      </div>

      <CategorySheet
        open={editing !== null}
        category={editing === "new" ? null : editing}
        onClose={() => setEditing(null)}
      />
      <ConfirmSheet
        open={deleting !== null}
        title={`${deleting?.name ?? ""} silinsin mi?`}
        confirmLabel="Sil"
        onConfirm={confirmDelete}
        onClose={() => setDeleting(null)}
      >
        Kategorideki harcamalar “Diğer”e taşınır; geçmiş aylardaki toplamlar değişmez.
      </ConfirmSheet>
    </div>
  );
}
