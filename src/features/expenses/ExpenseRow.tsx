import { isCash } from "../../domain/cash";
import { expenseTitle } from "../../domain/expenses";
import { installmentLabel } from "../../domain/installments";
import type { Category, Expense } from "../../domain/schemas";
import { CategoryIcon } from "../../ui/categoryIcons";
import { useMoney } from "../../ui/privacy";
import { IconTile, cx, flowTone } from "../../ui/primitives";

/**
 * Harcama satırı (ana ekran, işlemler, arama). Üstte başlık (yoksa kategori adı) ve tutar,
 * altında `meta` · kategori (başlık varsa) · taksit, en altta not en fazla iki satır.
 * Metin sütunu daralır ve kırpılır; tutar ve ikon hiç daralmaz, böylece birbirine girmez.
 */
export function ExpenseRow({
  expense: e,
  category,
  meta,
  iconSize = 38,
  onOpen,
}: {
  expense: Expense;
  category: Category | undefined;
  /** Alt satırın başına: göreli gün ya da kısa tarih. */
  meta?: string;
  iconSize?: number;
  onOpen: (e: Expense) => void;
}) {
  const money = useMoney();
  const title = expenseTitle(e, category?.name);
  const sub = [meta, e.title ? category?.name : null, e.installment && installmentLabel(e.installment), isCash(e) && "Nakit"].filter(Boolean).join(" · ");
  return (
    <li className="border-b border-line-soft last:border-0">
      <button
        type="button"
        onClick={() => onOpen(e)}
        className={cx("flex min-h-[58px] w-full gap-3 py-2.5 text-left", e.note ? "items-start" : "items-center")}
      >
        <IconTile size={iconSize}>
          <CategoryIcon icon={category?.icon ?? "tag"} />
        </IconTile>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex items-baseline gap-3">
            <span className="min-w-0 flex-1 truncate text-body">{title}</span>
            <span className={cx("flex-none text-body font-bold whitespace-nowrap", flowTone(-e.amount))}>
              {money.hidden ? money.tl(e.amount) : money.tl(-e.amount)}
            </span>
          </span>
          {sub && <span className="truncate text-label text-muted">{sub}</span>}
          {e.note && (
            // Kırpma iç kutuda: dolgulu kutuda üçüncü satır dolgudan görünürdü.
            <span className="mt-1 rounded-[10px] bg-line-soft px-2.5 py-1.5">
              <span className="line-clamp-2 text-label leading-[1.4] whitespace-pre-line text-ink/75 [overflow-wrap:anywhere]">{e.note}</span>
            </span>
          )}
        </span>
      </button>
    </li>
  );
}
