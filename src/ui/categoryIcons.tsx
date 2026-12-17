import type { CategoryIcon as CategoryIconKey } from "../db/seed";

/** Tasarımdaki kategori ikonları (24×24 çizgi). */
export const CATEGORY_ICON_PATHS: Record<CategoryIconKey, string> = {
  cart: "M2 3h3l2.7 12.4a1 1 0 0 0 1 .8h9.6a1 1 0 0 0 1-.8L21 7H6M9 20h.01M18 20h.01",
  food: "M4 3v8a2 2 0 0 0 2 2h1v8M7 3v6M10 3v8a2 2 0 0 1-2 2M17 21V3c-2 0-3 2-3 5v5h3",
  car: "M3 17v-4l2-5a2 2 0 0 1 2-1.5h10A2 2 0 0 1 19 8l2 5v4zM6 17v2M18 17v2M7 13h.01M17 13h.01",
  bolt: "M13 2 4 14h7l-1 8 9-12h-7z",
  bag: "M6 7h12l1 14H5zM9 7a3 3 0 0 1 6 0",
  sub: "M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3",
  game: "M7 7h10a5 5 0 0 1 0 10H7A5 5 0 0 1 7 7zM7 11v3M5.5 12.5h3M15.5 12h.01M18 13.5h.01",
  dots: "M5 12h.01M12 12h.01M19 12h.01",
  tag: "M20 12 12 20 4 12V4h8zM8 8h.01",
};

export const CATEGORY_ICON_LABELS: Record<CategoryIconKey, string> = {
  cart: "Market arabası",
  food: "Çatal bıçak",
  car: "Araba",
  bolt: "Şimşek",
  bag: "Alışveriş çantası",
  sub: "Yenileme",
  game: "Oyun kolu",
  dots: "Üç nokta",
  tag: "Etiket",
};

export function categoryIconPath(icon: string): string {
  return CATEGORY_ICON_PATHS[icon as CategoryIconKey] ?? CATEGORY_ICON_PATHS.tag;
}

export function PathIcon({ d, size = 18, strokeWidth = 1.8 }: { d: string; size?: number; strokeWidth?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}

export function CategoryIcon({ icon, size = 18 }: { icon: string; size?: number }) {
  return <PathIcon d={categoryIconPath(icon)} size={size} />;
}
