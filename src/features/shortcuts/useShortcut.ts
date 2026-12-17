import { useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { readShortcut } from "../../ui/shortcuts";
import { useAssetSheets } from "../assets/AssetSheets";
import { useQuickAdd } from "../quick-add/QuickAdd";

/** Ana ekran kısayoluyla açıldıysa eylemi bir kez uygular ve adresi temizler. */
export function useShortcut() {
  const navigate = useNavigate();
  const { openNew } = useQuickAdd();
  const { openBalance } = useAssetSheets();

  useEffect(() => {
    const action = readShortcut(window.location.search);
    if (!action) return;
    if (action === "harcamalar") {
      void navigate({ to: "/harcamalar", search: {}, replace: true });
      return;
    }
    // Ana ekran arkada kalır; sheet kapanınca kullanıcı oradadır.
    void navigate({ to: "/", search: {}, replace: true });
    if (action === "harcama") openNew();
    else openBalance();
    // Yalnızca açılışta çalışır.
  }, []);
}
