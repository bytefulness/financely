/**
 * Ana ekran kısayolları: uygulama ikonuna uzun basınca çıkan menü (Android, masaüstü Chrome/Edge).
 * Manifest bu listeden üretilir; kısayol `/?kisayol=<eylem>` adresini açar, uygulama açılışta
 * eylemi uygular ve parametreyi adresten siler (geri tuşu ya da yenileme tekrar açmasın).
 */
export const SHORTCUT_PARAM = "kisayol";

export const SHORTCUTS = [
  { action: "harcama", name: "Harcama ekle", short_name: "Harcama", icon: "shortcut-add.png" },
  { action: "bakiye", name: "Bakiye gir", short_name: "Bakiye", icon: "shortcut-balance.png" },
  { action: "harcamalar", name: "Bu ayın harcamaları", short_name: "Harcamalar", icon: "shortcut-expenses.png" },
] as const;

export type ShortcutAction = (typeof SHORTCUTS)[number]["action"];

export function shortcutUrl(action: ShortcutAction): string {
  return `/?${SHORTCUT_PARAM}=${action}`;
}

/** Adresteki kısayol eylemi; yoksa ya da tanınmıyorsa null. */
export function readShortcut(search: string): ShortcutAction | null {
  const value = new URLSearchParams(search).get(SHORTCUT_PARAM);
  return SHORTCUTS.find((s) => s.action === value)?.action ?? null;
}

/** Web uygulaması manifestindeki `shortcuts` alanı. */
export function manifestShortcuts() {
  return SHORTCUTS.map((s) => ({
    name: s.name,
    short_name: s.short_name,
    url: shortcutUrl(s.action),
    icons: [{ src: `/${s.icon}`, sizes: "192x192", type: "image/png" }],
  }));
}
