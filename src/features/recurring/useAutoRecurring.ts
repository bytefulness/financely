import { useEffect } from "react";
import { repo } from "../../db";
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
        const added = await repo.runAutoRecurring();
        if (added.length === 1) toast(`${added[0]!.note ?? "Düzenli ödeme"} eklendi`, "success");
        else if (added.length > 1) toast(`${added.length} düzenli ödeme eklendi`, "success");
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
