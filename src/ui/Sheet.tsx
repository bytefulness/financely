import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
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

  // Ekran klavyesi açıkken sheet klavyenin üstünde dursun. iOS ve Android (varsayılan) klavye
  // açılınca yalnızca görünür alanı küçültür; sabit konumlu diyalog klavyenin altında kalır.
  // Aradaki fark --kb olarak verilir: alt boşluk ve azami yükseklik ona göre.
  useEffect(() => {
    const dialog = ref.current;
    const vv = window.visualViewport;
    if (!open || !dialog || !vv) return;
    const update = () => {
      // Parmakla yakınlaştırılmışken fark klavyeden gelmez; o zaman dokunma.
      const kb = vv.scale > 1.01 ? 0 : Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      dialog.style.setProperty("--kb", `${Math.round(kb)}px`);
    };
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
      dialog.style.removeProperty("--kb");
    };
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
      className="m-0 mx-auto mt-auto mb-[var(--kb,0px)] max-h-[calc(94dvh-var(--kb,0px))] w-full max-w-[430px] overflow-y-auto overscroll-contain rounded-t-[32px] bg-surface p-0 text-ink backdrop:bg-ink/45"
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
