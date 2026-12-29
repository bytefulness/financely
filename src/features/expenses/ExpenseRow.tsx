import { isCash } from "../../domain/cash";
import { localToday, monthOf } from "../../domain/dates";
import { monthName } from "../../domain/format";
import { isCardCharge, statementOf } from "../../domain/statement";
import { useCutoff } from "../../ui/cycle";
import { expenseTitle } from "../../domain/expenses";
import { installmentLabel } from "../../domain/installments";
import type { Category, Expense } from "../../domain/schemas";
import { CategoryIcon } from "../../ui/categoryIcons";
import { useMoney } from "../../ui/privacy";
import { IconTile, cx, flowTone } from "../../ui/primitives";

/**
 * Kayıt saati ("14:05"). Yalnızca harcama, girildiği güne yazılmışsa: geçmiş bir güne
 * sonradan girilen harcamada saat işlemin saati değildir. Düzenli ödemeler kendiliğinden
 * eklendiği için ve eski kayıtlar (saat yok) gösterilmez.
 */
export function expenseClock(e: Pick<Expense, "date" | "createdAt" | "recurringId">): string | null {
  if (e.createdAt === undefined || e.recurringId) return null;
  const d = new Date(e.createdAt);
  if (localToday(d) !== e.date) return null;
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/**
 * Harcama satırı (ana ekran, işlemler, arama). Üstte başlık (yoksa kategori adı) ve tutar,
 * altında `meta` · saat · kategori (başlık varsa) · taksit, en altta not en fazla iki satır.
 * Metin sütunu daralır ve kırpılır; tutar ve ikon hiç daralmaz, böylece birbirine girmez.
 */
export function ExpenseRow({
  expense: e,
  category,
  meta,
  iconSize = 38,
  statementTag = true,
  onOpen,
}: {
  expense: Expense;
  category: Category | undefined;
  /** Alt satırın başına: göreli gün ya da kısa tarih. */
  meta?: string;
  iconSize?: number;
  /** Kesimden sonraki kart harcamasında "Ocak ekstresi" etiketi (ekstre ekranında gereksiz). */
  statementTag?: boolean;
  onOpen: (e: Expense) => void;
}) {
  const money = useMoney();
  const cutoff = useCutoff();
  // Ay içinde kesimden sonra yapılan kart harcaması gelecek ayın ekstresine yazılır.
  const stmt = statementTag && isCardCharge(e) ? statementOf(e.date, cutoff) : null;
  const nextStatement = stmt && stmt !== monthOf(e.date) ? `${monthName(stmt)} ekstresi` : null;
  const title = expenseTitle(e, category?.name);
  const sub = [meta, expenseClock(e), e.title ? category?.name : null, e.installment && installmentLabel(e.installment), isCash(e) && "Nakit", nextStatement].filter(Boolean).join(" · ");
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
