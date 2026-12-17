import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { CloseIcon } from "./icons";
import { Toaster } from "./Toast";

/**
 * Alttan açılan sayfa. Yerel <dialog> kullanır: odak tuzağı, Esc ile kapanma
 * ve arka plan inert'liği tarayıcıdan gelir.
 */
export function Sheet({
  open,
  onClose,
  title,
  children,
  titleId,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  titleId?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  // Programla kapatınca gelen `close` olayı onClose'u tetiklemesin; yoksa bir sheet'ten
  // diğerine geçerken (ör. detay → onay) yeni açılanın durumu silinir.
  const openRef = useRef(open);

  // İçerik, diyalog açıldıktan sonra (aynı karede, boyamadan önce) çizilir: kapalı
  // diyalogdaki alan odak alamaz, böylece içerideki autoFocus çalışır.
  const [shown, setShown] = useState(false);

  useLayoutEffect(() => {
    openRef.current = open;
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
    setShown(open);
  }, [open]);

  // Kapanınca içerik sıfırlansın: açık değilken çocukları çizme.
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-label={titleId ? undefined : typeof title === "string" ? title : undefined}
      onClose={() => {
        if (openRef.current) onClose();
      }}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="m-0 mx-auto mt-auto max-h-[94dvh] w-full max-w-[430px] overflow-y-auto overscroll-contain rounded-t-[32px] bg-surface p-0 text-ink backdrop:bg-ink/45"
    >
      {open && shown && (
        <div className="flex flex-col gap-4 px-5 pt-2.5 pb-[max(24px,env(safe-area-inset-bottom))]">
          <div className="mx-auto h-[5px] w-10 flex-none rounded-full bg-line" aria-hidden="true" />
          <header className="flex items-center justify-between gap-3">
            <h2 id={titleId} className="text-[17px] font-bold">
              {title}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Kapat"
              className="-mr-1 flex size-11 flex-none items-center justify-center rounded-full"
            >
              <span className="flex size-9 items-center justify-center rounded-full bg-bg text-ink">
                <CloseIcon size={16} />
              </span>
            </button>
          </header>
          {children}
          <Toaster placement="sheet" />
        </div>
      )}
    </dialog>
  );
}
