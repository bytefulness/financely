/**
 * Yeni sürüm yayınlanınca eski sürümün dosya adları (hash) sunucudan kalkar. Telefonda açık
 * kalmış eski sürüm bir parçayı sonradan yüklemeye kalkarsa tarayıcı "modül yüklenemedi"
 * hatası verir. Bu durumda sayfayı bir kez yenilemek yeni sürümü getirir.
 */

const KEY = "finans:staleReload";
/** Bu süre içinde ikinci kez yenilenmez (sonsuz döngü olmasın). */
const WINDOW_MS = 15_000;

/** Tarayıcıların "dinamik modül yüklenemedi" mesajları. */
export function isChunkLoadError(error: unknown): boolean {
  const msg = error instanceof Error ? `${error.name} ${error.message}` : String(error ?? "");
  return /dynamically imported module|Importing a module script failed|error loading dynamically imported|module script|MIME type|ChunkLoadError|Loading chunk .* failed/i.test(msg);
}

/** Son yenilemeden bu yana yeterli süre geçtiyse yeniler ve true döner. */
export function reloadOnce(now: number = Date.now(), storage: Pick<Storage, "getItem" | "setItem"> = sessionStorage, reload = () => location.reload()): boolean {
  let last = 0;
  try {
    last = Number(storage.getItem(KEY)) || 0;
  } catch {
    /* yok say */
  }
  if (now - last < WINDOW_MS) return false;
  try {
    storage.setItem(KEY, String(now));
  } catch {
    /* yok say */
  }
  reload();
  return true;
}
