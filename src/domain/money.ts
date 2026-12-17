/**
 * Para: kuruş cinsinden tamsayı (1 TL = 100). Biçim tr-TR: ₺31.420, ₺842,50, %38,2.
 * Eksi işareti tipografik (U+2212), tasarımdaki gibi: −₺842.
 */

export type Kurus = number;

export const MINUS = "\u2212";
export const MASKED_AMOUNT = "₺ ••••••";

const intFmt = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 });
const decFmt = new Intl.NumberFormat("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function tlToKurus(tl: number): Kurus {
  if (!Number.isFinite(tl)) throw new Error(`Geçersiz tutar: ${tl}`);
  return Math.round(tl * 100);
}

export function kurusToTl(kurus: Kurus): number {
  return kurus / 100;
}

export type FormatTLOptions = {
  /** "auto": kuruş varsa 2 hane, yoksa hiç. Varsayılan "auto". */
  decimals?: "auto" | 0 | 2;
  /** "always": pozitifte de + yaz (ör. +₺6.120). Varsayılan "auto". */
  sign?: "auto" | "always";
};

export function formatTL(kurus: Kurus, { decimals = "auto", sign = "auto" }: FormatTLOptions = {}): string {
  if (!Number.isInteger(kurus)) throw new Error(`Kuruş tamsayı olmalı: ${kurus}`);
  const abs = Math.abs(kurus);
  const useDecimals = decimals === 2 || (decimals === "auto" && abs % 100 !== 0);
  const body = useDecimals ? decFmt.format(abs / 100) : intFmt.format(Math.round(abs / 100));
  const prefix = kurus < 0 ? MINUS : sign === "always" && kurus > 0 ? "+" : "";
  return `${prefix}₺${body}`;
}

/** Oran (0,382) → "%38,2". */
export function formatPercent(ratio: number, { digits = 1, sign = "auto" }: { digits?: number; sign?: "auto" | "always" } = {}): string {
  const fmt = new Intl.NumberFormat("tr-TR", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const pct = ratio * 100;
  const rounded = Number(pct.toFixed(digits));
  const prefix = rounded < 0 ? MINUS : sign === "always" && rounded > 0 ? "+" : "";
  return `${prefix}%${fmt.format(Math.abs(rounded))}`;
}

/** Gram: "12,5 g". En fazla 3 ondalık. */
export function formatGrams(grams: number): string {
  return `${new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 3 }).format(grams)} g`;
}

/**
 * Kullanıcı girdisini kuruşa çevirir. tr-TR alışkanlığı: nokta binlik, virgül ondalık.
 * "1.234,56" → 123456, "842,5" → 84250, "35000" → 3500000, "₺ 1.250" → 125000.
 * Virgül yoksa ve tek nokta 1–2 haneyle bitiyorsa ("12.5") ondalık kabul edilir.
 * Geçersiz girdide null döner.
 */
export function parseTL(input: string): Kurus | null {
  let s = input.replace(/[₺\s\u00a0]/g, "").replace(MINUS, "-");
  if (s === "" || s === "-") return null;
  const negative = s.startsWith("-");
  if (negative) s = s.slice(1);

  let intPart: string;
  let fracPart = "";
  if (s.includes(",")) {
    const parts = s.split(",");
    if (parts.length !== 2) return null;
    [intPart, fracPart] = parts as [string, string];
    if (intPart.includes(".")) {
      if (!/^\d{1,3}(\.\d{3})+$/.test(intPart)) return null;
      intPart = intPart.replace(/\./g, "");
    }
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    intPart = s.replace(/\./g, "");
  } else if (/^\d+\.\d{1,2}$/.test(s)) {
    [intPart, fracPart] = s.split(".") as [string, string];
  } else {
    intPart = s;
  }

  if (intPart === "") intPart = "0";
  if (!/^\d+$/.test(intPart) || !/^\d{0,2}$/.test(fracPart)) return null;
  const kurus = Number(intPart) * 100 + Number(fracPart.padEnd(2, "0"));
  if (!Number.isSafeInteger(kurus)) return null;
  return negative ? -kurus : kurus;
}

export function sumKurus(values: Iterable<Kurus>): Kurus {
  let total = 0;
  for (const v of values) total += v;
  return total;
}
