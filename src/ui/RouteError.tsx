import { type ErrorComponentProps } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { isChunkLoadError, reloadOnce } from "./staleBuild";

/** Rota çizilirken hata: eski sürüm parçasıysa sessizce yenilenir, değilse Türkçe hata ekranı. */
export function RouteError({ error }: ErrorComponentProps) {
  const stale = isChunkLoadError(error);
  const [reloading, setReloading] = useState(stale);
  useEffect(() => {
    if (stale && !reloadOnce()) setReloading(false);
  }, [stale]);

  if (reloading) return <p className="pt-10 text-center text-body text-muted">Yeni sürüm yükleniyor…</p>;
  return (
    <section className="flex flex-col gap-3 pt-6" role="alert">
      <h1 className="text-title">Bir şeyler ters gitti</h1>
      <p className="text-body leading-relaxed text-muted">
        {stale
          ? "Uygulamanın yeni sürümü yüklenemedi. İnternet bağlantını kontrol edip yeniden dene."
          : "Bu ekran açılamadı. Verilerin cihazında duruyor; sayfayı yenilemek genelde yeter."}
      </p>
      <div className="flex gap-2">
        <button type="button" onClick={() => location.reload()} className="h-12 flex-1 rounded-full bg-ink text-[15px] font-bold text-white">
          Yenile
        </button>
        <a href="/" className="flex h-12 flex-1 items-center justify-center rounded-full bg-accent-soft text-[15px] font-bold text-accent-ink">
          Ana ekran
        </a>
      </div>
      {!stale && error instanceof Error && <p className="text-label break-words text-faint">{error.message}</p>}
    </section>
  );
}
