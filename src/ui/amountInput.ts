/**
 * Tuş takımıyla tutar girişi. Değer, kullanıcının gördüğü tr-TR biçiminin ham hali:
 * yalnızca rakamlar ve en fazla bir virgül ("35000", "842,5").
 */

export type AmountKey = "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "," | "del";

const MAX_INT_DIGITS = 9;

export function pressAmountKey(value: string, key: AmountKey): string {
  if (key === "del") return value.length > 1 ? value.slice(0, -1) : "0";
  if (key === ",") return value.includes(",") ? value : `${value},`;

  const [int, frac] = value.split(",") as [string, string | undefined];
  if (frac !== undefined) return frac.length >= 2 ? value : value + key;
  if (int === "0") return key;
  return int.length >= MAX_INT_DIGITS ? value : value + key;
}

/** "35000,5" → "35.000,5" (yazarken). */
export function displayAmount(value: string): string {
  const [int, frac] = value.split(",") as [string, string | undefined];
  const grouped = new Intl.NumberFormat("tr-TR").format(Number(int || "0"));
  return frac === undefined ? grouped : `${grouped},${frac}`;
}

/** Kuruştan düzenlenebilir ham değere: 84250 → "842,5", 3500000 → "35000". */
export function amountValueFromKurus(kurus: number): string {
  const int = Math.floor(kurus / 100);
  const frac = kurus % 100;
  if (frac === 0) return String(int);
  return `${int},${String(frac).padStart(2, "0").replace(/0$/, "")}`;
}

/** Ham değer → kuruş. "245," gibi yarım girişler de geçerli. */
export function amountValueToKurus(value: string): number {
  const [int, frac = ""] = value.split(",") as [string, string | undefined];
  return Number(int || "0") * 100 + Number(frac.padEnd(2, "0").slice(0, 2));
}
