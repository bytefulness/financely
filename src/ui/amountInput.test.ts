import { describe, expect, it } from "vitest";
import { amountValueFromKurus, amountValueToKurus, displayAmount, pressAmountKey, type AmountKey } from "./amountInput";

const type = (keys: string) => [...keys].reduce((v, k) => pressAmountKey(v, (k === "<" ? "del" : k) as AmountKey), "0");

describe("tuş takımı", () => {
  it("baştaki sıfırı değiştirir, virgülü bir kez ekler, iki ondalıkta durur", () => {
    expect(type("245")).toBe("245");
    expect(type("0,5")).toBe("0,5");
    expect(type(",,5")).toBe("0,5");
    expect(type("12,345")).toBe("12,34");
    expect(type("1<<")).toBe("0");
    expect(type("1234567890")).toBe("123456789");
  });

  it("görünüm ve kuruş dönüşümü", () => {
    expect(displayAmount("35000,5")).toBe("35.000,5");
    expect(displayAmount("0")).toBe("0");
    expect(amountValueToKurus("842,5")).toBe(84_250);
    expect(amountValueToKurus("245,")).toBe(24_500);
    expect(amountValueToKurus("0,05")).toBe(5);
    expect(amountValueFromKurus(84_250)).toBe("842,5");
    expect(amountValueFromKurus(5)).toBe("0,05");
    expect(amountValueFromKurus(3_500_000)).toBe("35000");
  });
});
