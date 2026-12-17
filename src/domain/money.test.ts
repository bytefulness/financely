import { describe, expect, it } from "vitest";
import { MINUS, formatGrams, formatPercent, formatTL, groupAmountInput, kurusToTl, parseTL, tlToKurus } from "./money";

describe("formatTL", () => {
  it("tasarımdaki biçim: binlik nokta, kuruş yoksa ondalık yok", () => {
    expect(formatTL(3_142_000)).toBe("₺31.420");
    expect(formatTL(24_864_000)).toBe("₺248.640");
    expect(formatTL(0)).toBe("₺0");
  });

  it("kuruş varsa iki hane virgülle", () => {
    expect(formatTL(84_250)).toBe("₺842,50");
    expect(formatTL(5)).toBe("₺0,05");
  });

  it("eksi tipografik, artı istenirse yazılır", () => {
    expect(formatTL(-84_200)).toBe(`${MINUS}₺842`);
    expect(formatTL(612_000, { sign: "always" })).toBe("+₺6.120");
    expect(formatTL(0, { sign: "always" })).toBe("₺0");
  });

  it("ondalık zorlanabilir", () => {
    expect(formatTL(100, { decimals: 2 })).toBe("₺1,00");
    expect(formatTL(84_250, { decimals: 0 })).toBe("₺843");
  });

  it("tamsayı olmayan kuruşu reddeder", () => {
    expect(() => formatTL(1.5)).toThrow();
  });
});

describe("formatPercent", () => {
  it("tr-TR yüzde biçimi", () => {
    expect(formatPercent(0.382)).toBe("%38,2");
    expect(formatPercent(0.085, { sign: "always" })).toBe("+%8,5");
    expect(formatPercent(-0.031)).toBe(`${MINUS}%3,1`);
    expect(formatPercent(0.9, { digits: 0 })).toBe("%90");
  });

  it("yuvarlanınca sıfır olan değerde işaret yok", () => {
    expect(formatPercent(-0.00001)).toBe("%0,0");
  });
});

describe("formatGrams", () => {
  it("en fazla 3 ondalık", () => {
    expect(formatGrams(12.5)).toBe("12,5 g");
    expect(formatGrams(1234.5678)).toBe("1.234,568 g");
  });
});

describe("dönüşümler", () => {
  it("kayan nokta hatası kuruşa yansımaz", () => {
    expect(tlToKurus(0.1 + 0.2)).toBe(30);
    expect(tlToKurus(19.99)).toBe(1_999);
    expect(kurusToTl(1_999)).toBe(19.99);
  });
});

describe("parseTL", () => {
  it.each([
    ["1.234,56", 123_456],
    ["842,5", 84_250],
    ["35000", 3_500_000],
    ["35.000", 3_500_000],
    ["1.250.000", 125_000_000],
    ["₺ 1.250", 125_000],
    ["12.5", 1_250],
    [",5", 50],
    ["0", 0],
    [`${MINUS}842`, -84_200],
    ["-1.000,10", -100_010],
  ])("%s → %d", (input, expected) => {
    expect(parseTL(input)).toBe(expected);
  });

  it.each(["", "abc", "1,2,3", "12,345", "1.23.4", "1.2345,6", "--5", "₺"])("geçersiz: %s", (input) => {
    expect(parseTL(input)).toBeNull();
  });
});

describe("groupAmountInput", () => {
  it.each([
    ["", ""],
    ["8", "8"],
    ["8000", "8.000"],
    ["1234567", "1.234.567"],
    ["8.0000", "80.000"],
    ["1234,5", "1.234,5"],
    ["1234,567", "1.234,56"],
    ["1.234,", "1.234,"],
    ["12.", "12,"],
    ["12.5", "12,5"],
    [",5", "0,5"],
    ["₺ 2 500", "2.500"],
    ["007", "7"],
    ["20000", "20.000"],
    ["200000", "200.000"],
  ])("%s → %s", (input, expected) => {
    expect(groupAmountInput(input)).toBe(expected);
  });

  it("kayıtlı tutarın düzenleme metni olduğu gibi kalır", () => {
    for (const k of [2_000_000, 20_000_000, 123_456, 5, 99_999_999_900]) {
      const text = formatTL(k).slice(1);
      expect(groupAmountInput(text)).toBe(text);
      expect(parseTL(groupAmountInput(text))).toBe(k);
    }
  });

  it("silerken nokta ondalığa dönmez", () => {
    expect(groupAmountInput("1.00", { deleting: true })).toBe("100");
    expect(groupAmountInput("12.34", { deleting: true })).toBe("1.234");
  });

  it("biçimlenen her değer parseTL ile aynı tutara döner", () => {
    for (const raw of ["8000", "1234,5", "12.5", "1000000", "0,99"]) {
      const shown = groupAmountInput(raw);
      expect(parseTL(shown)).toBe(parseTL(raw.replace(".", ",")));
    }
  });
});
