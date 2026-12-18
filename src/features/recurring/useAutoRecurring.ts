import { useEffect } from "react";
import { repo, undoLog } from "../../db";
import { undoToken } from "../../ui/undoable";
import { toast } from "../../ui/Toast";

/**
 * "Sormadan ekle" açık düzenli ödemelerin vadesi gelenlerini açılışta ve uygulamaya
 * her dönüşte ekler. Yazma tek işlemde ve sıralı olduğundan üst üste çalışsa da bir ay
 * iki kez eklenmez.
 */
export function useAutoRecurring() {
  useEffect(() => {
    async function run() {
      try {
        // Eklenecek bir şey yoksa sessiz kalır; eklenirse bildirim geri alınabilir.
        const { result: added, token } = await undoLog.track(() => repo.runAutoRecurring());
        if (!token) return;
        const text = added.length === 1 ? `${added[0]!.title ?? "Düzenli ödeme"} eklendi` : `${added.length} düzenli ödeme eklendi`;
        toast(text, "success", { label: "Geri al", run: () => void undoToken(token) });
      } catch {
        /* sonraki açılışta yeniden denenir */
      }
    }
    void run();
    const onVisible = () => document.visibilityState === "visible" && void run();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);
}
