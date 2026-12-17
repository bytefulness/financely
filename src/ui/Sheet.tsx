import { useEffect, useRef, type ReactNode } from "react";
import { CloseIcon } from "./icons";

/**
 * Alttan açılan sayfa. Yerel <dialog> kullanır: odak tuzağı, Esc ile kapanma
 * ve arka plan inert'liği tarayıcıdan gelir.
 */
export function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onClick={(e) => {
        // Arka plana (dialog'un kendisine) tıklanınca kapat.
        if (e.target === e.currentTarget) onClose();
      }}
      className="m-0 mt-auto mx-auto w-full max-w-[430px] max-h-[92dvh] rounded-t-[28px] bg-surface p-0 text-ink backdrop:bg-ink/40"
    >
      <div className="flex flex-col gap-4 px-5 pt-3 pb-[max(24px,env(safe-area-inset-bottom))]">
        <div className="mx-auto h-1 w-10 rounded-full bg-line" aria-hidden="true" />
        <header className="flex items-center justify-between">
          <h2 className="text-[20px] font-bold">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="flex size-11 items-center justify-center rounded-full bg-bg text-ink"
          >
            <CloseIcon size={18} />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
