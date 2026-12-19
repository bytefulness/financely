import type { Transaction } from "dexie";
import { CASH_ACCOUNT_ID } from "../domain/cash";
import { Account, Category } from "../domain/schemas";

/**
 * Sabit kimlikler: v1'de her birinden tam bir tane var ve kod bunlara adıyla
 * başvuruyor ("Diğer" silinemez, aktarım kâr payı ↔ altın arasında).
 */
export const OTHER_CATEGORY_ID = "00000000-0000-4000-8000-000000000008";
export const PROFIT_ACCOUNT_ID = "00000000-0000-4000-8000-0000000000a1";
export const GOLD_ACCOUNT_ID = "00000000-0000-4000-8000-0000000000a2";
/** Cüzdan (nakit): sonradan eklendi (sürüm 4); eski veritabanlarına ve yedeklere yükseltmede eklenir. */
export { CASH_ACCOUNT_ID };

/** Kategori ikon anahtarları; SVG karşılıkları ui/ katmanındadır. */
export const CATEGORY_ICONS = [
  "cart", "food", "coffee", "car", "fuel", "bus", "plane",
  "home", "bolt", "droplet", "wifi", "phone", "sub",
  "bag", "shirt", "sparkles", "scissors",
  "health", "pill", "edu", "book", "baby", "paw", "dumbbell",
  "game", "film", "music", "wine", "gift", "heart", "sun", "umbrella",
  "bank", "card", "receipt", "wrench", "laptop", "tag", "dots",
] as const;
export type CategoryIcon = (typeof CATEGORY_ICONS)[number];

const DEFAULT_CATEGORIES: ReadonlyArray<{ name: string; icon: CategoryIcon }> = [
  { name: "Market", icon: "cart" },
  { name: "Yeme-içme", icon: "food" },
  { name: "Araç & ulaşım", icon: "car" },
  { name: "Faturalar", icon: "bolt" },
  { name: "Alışveriş", icon: "bag" },
  { name: "Abonelikler", icon: "sub" },
  { name: "Eğlence", icon: "game" },
  { name: "Diğer", icon: "dots" },
];

export function defaultCategories(): Category[] {
  return DEFAULT_CATEGORIES.map(({ name, icon }, order) =>
    Category.parse({
      id: name === "Diğer" ? OTHER_CATEGORY_ID : `00000000-0000-4000-8000-00000000000${order}`,
      name,
      icon,
      order,
      monthlyBudget: null,
      archived: false,
    }),
  );
}

export function defaultAccounts(): Account[] {
  return [
    Account.parse({ id: PROFIT_ACCOUNT_ID, kind: "profitShare", name: "Katılım hesabı" }),
    Account.parse({ id: GOLD_ACCOUNT_ID, kind: "gold", name: "Altın" }),
    cashAccount(),
  ];
}

export function cashAccount(): Account {
  return Account.parse({ id: CASH_ACCOUNT_ID, kind: "cash", name: "Cüzdan" });
}

/** İlk açılışta 8 varsayılan kategori ve üç hesap (kâr payı, altın, cüzdan). */
export async function seed(tx: Transaction): Promise<void> {
  await tx.table("categories").bulkAdd(defaultCategories());
  await tx.table("accounts").bulkAdd(defaultAccounts());
}
