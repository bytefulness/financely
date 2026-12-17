import type { CategoryIcon as CategoryIconKey } from "../db/seed";

/** Tam daire, tek path içinde: iki yay. */
const circle = (cx: number, cy: number, r: number) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;

/** Kategori ikonları (24×24 çizgi). İlk dokuzu tasarımdan; gerisi aynı çizgi dilinde. */
export const CATEGORY_ICON_PATHS: Record<CategoryIconKey, string> = {
  cart: "M2 3h3l2.7 12.4a1 1 0 0 0 1 .8h9.6a1 1 0 0 0 1-.8L21 7H6M9 20h.01M18 20h.01",
  food: "M4 3v8a2 2 0 0 0 2 2h1v8M7 3v6M10 3v8a2 2 0 0 1-2 2M17 21V3c-2 0-3 2-3 5v5h3",
  coffee: "M17 8h1a4 4 0 1 1 0 8h-1M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4zM6 2v2M10 2v2M14 2v2",
  car: "M3 17v-4l2-5a2 2 0 0 1 2-1.5h10A2 2 0 0 1 19 8l2 5v4zM6 17v2M18 17v2M7 13h.01M17 13h.01",
  fuel: "M3 22h12M4 9h10M14 22V4a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v18M14 13h2a2 2 0 0 1 2 2v2a2 2 0 0 0 4 0V9.8a2 2 0 0 0-.6-1.4L18 5",
  bus: "M6 3h12a2 2 0 0 1 2 2v12H4V5a2 2 0 0 1 2-2zM4 11h16M7 17v3M17 17v3M8 14h.01M16 14h.01",
  plane: "M2 13.5 22 6l-4.5 14-5-6.5zM12.5 13.5 22 6M12.5 13.5V19l2.5-2.5",
  home: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  bolt: "M13 2 4 14h7l-1 8 9-12h-7z",
  droplet: "M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5S12.5 5.5 12 3c-.5 2.5-2 4.9-4 6.5S5 13 5 15a7 7 0 0 0 7 7z",
  wifi: "M5 12.5a11 11 0 0 1 14 0M1.5 9a16 16 0 0 1 21 0M8.5 16a6 6 0 0 1 7 0M12 20h.01",
  phone: "M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM11 18h2",
  sub: "M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3",
  bag: "M6 7h12l1 14H5zM9 7a3 3 0 0 1 6 0",
  shirt: "M8 3 3 6l2 4 2-1v12h10V9l2 1 2-4-5-3a4 4 0 0 1-8 0z",
  sparkles: "M11 3l1.9 5.1L18 10l-5.1 1.9L11 17l-1.9-5.1L4 10l5.1-1.9zM18.5 14l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z",
  scissors: `${circle(6, 6, 3)}${circle(6, 18, 3)}M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12`,
  health: "M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7zM3.5 12H9l1.5-2.5 3 5 1.5-2.5h5.5",
  pill: "M10.5 20.5l10-10a5 5 0 0 0-7-7l-10 10a5 5 0 0 0 7 7zM8.5 8.5l7 7",
  edu: "M22 9 12 4 2 9l10 5zM6 11v5c3 2.7 9 2.7 12 0v-5M22 9v6",
  book: "M4 19.5A2.5 2.5 0 0 1 6.5 17H20V2H6.5A2.5 2.5 0 0 0 4 4.5zM4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5",
  baby: `${circle(12, 13, 8)}M9.5 12h.01M14.5 12h.01M10 16c1.2.8 2.8.8 4 0M12 5c0-1.5 1-2.5 2.5-2.5`,
  paw: `${circle(11, 4, 2)}${circle(18, 8, 2)}${circle(20, 16, 2)}${circle(4, 8, 2)}M9 10a5 5 0 0 1 5 5v3.5a3.5 3.5 0 0 1-6.8 1C6.5 17.5 5 17 4.5 16.8A3.5 3.5 0 0 1 9 10z`,
  dumbbell: "M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11M2 12h1.5M20.5 12H22",
  game: "M7 7h10a5 5 0 0 1 0 10H7A5 5 0 0 1 7 7zM7 11v3M5.5 12.5h3M15.5 12h.01M18 13.5h.01",
  film: "M3 3h18v18H3zM7 3v18M17 3v18M3 7.5h4M3 12h18M3 16.5h4M17 7.5h4M17 16.5h4",
  music: `M9 18V5l12-2v13${circle(6, 18, 3)}${circle(18, 16, 3)}`,
  wine: "M8 22h8M12 15v7M12 15a5 5 0 0 0 5-5c0-2-.5-4-2-8H9c-1.5 4-2 6-2 8a5 5 0 0 0 5 5zM7.2 9h9.6",
  gift: "M3 8h18v4H3zM5 12v9h14v-9M12 8v13M12 8H7.5a2.5 2.5 0 0 1 0-5C11 3 12 8 12 8zM12 8h4.5a2.5 2.5 0 0 0 0-5C13 3 12 8 12 8z",
  heart: "M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7z",
  sun: `${circle(12, 12, 4)}M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4`,
  umbrella: "M22 12a10 10 0 0 0-20 0zM12 2v1M12 12v7a2 2 0 0 0 4 0",
  bank: "M3 21h18M5 17h14M6 17v-6M10 17v-6M14 17v-6M18 17v-6M12 3l9 5H3z",
  card: "M2 5h20v14H2zM2 10h20M6 15h4",
  receipt: "M5 2h14v20l-3-2-2 2-2-2-2 2-2-2-3 2zM9 7h6M9 11h6M9 15h3",
  wrench: "M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.8-3.8a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9z",
  laptop: "M4 5h16v11H4zM2 20h20",
  tag: "M20 12 12 20 4 12V4h8zM8 8h.01",
  dots: "M5 12h.01M12 12h.01M19 12h.01",
};

export const CATEGORY_ICON_LABELS: Record<CategoryIconKey, string> = {
  cart: "Market arabası",
  food: "Çatal bıçak",
  coffee: "Kahve",
  car: "Araba",
  fuel: "Yakıt",
  bus: "Otobüs",
  plane: "Seyahat",
  home: "Ev",
  bolt: "Şimşek",
  droplet: "Su damlası",
  wifi: "İnternet",
  phone: "Telefon",
  sub: "Yenileme",
  bag: "Alışveriş çantası",
  shirt: "Giysi",
  sparkles: "Bakım",
  scissors: "Makas",
  health: "Sağlık",
  pill: "İlaç",
  edu: "Eğitim",
  book: "Kitap",
  baby: "Bebek",
  paw: "Evcil hayvan",
  dumbbell: "Spor",
  game: "Oyun kolu",
  film: "Film",
  music: "Müzik",
  wine: "İçecek",
  gift: "Hediye",
  heart: "Kalp",
  sun: "Tatil",
  umbrella: "Sigorta",
  bank: "Banka",
  card: "Kredi kartı",
  receipt: "Fiş",
  wrench: "Tamir",
  laptop: "Bilgisayar",
  tag: "Etiket",
  dots: "Üç nokta",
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
