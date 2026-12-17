import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  addDays,
  addMonths,
  daysBetween,
  isMonthKey,
  isValidDay,
  lastDayOfMonth,
  localToday,
  monthOf,
} from "./dates";

describe("dates", () => {
  it("gün farkı ay ve yıl sınırlarında doğru", () => {
    expect(daysBetween("2026-11-01", "2026-12-01")).toBe(30);
    expect(daysBetween("2026-12-31", "2027-01-01")).toBe(1);
    expect(daysBetween("2028-02-28", "2028-03-01")).toBe(2);
  });

  it("yaz saati geçişinden etkilenmez", () => {
    expect(daysBetween("2026-03-28", "2026-03-30")).toBe(2);
    expect(addDays("2026-10-24", 2)).toBe("2026-10-26");
  });

  it("ay aritmetiği", () => {
    expect(addMonths("2026-01", -1)).toBe("2025-12");
    expect(addMonths("2026-11", 3)).toBe("2027-02");
    expect(lastDayOfMonth("2028-02")).toBe("2028-02-29");
    expect(lastDayOfMonth("2026-02")).toBe("2026-02-28");
    expect(monthOf("2026-12-17")).toBe("2026-12");
  });

  it("doğrulama", () => {
    expect(isValidDay("2026-02-29")).toBe(false);
    expect(isValidDay("2028-02-29")).toBe(true);
    expect(isMonthKey("2026-13")).toBe(false);
    expect(isMonthKey("2026-00")).toBe(false);
    expect(isMonthKey("2026-11")).toBe(true);
  });

  it("yerel bugün, cihaz saatine göre", () => {
    expect(localToday(new Date(2026, 11, 17, 23, 59))).toBe("2026-12-17");
  });
});

describe("domain saflığı", () => {
  it("domain/ yalnızca zod ve kendi dosyalarını import eder", () => {
    const dir = import.meta.dirname;
    const files = readdirSync(dir).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"));
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) {
      const src = readFileSync(join(dir, f), "utf8");
      const specifiers = [...src.matchAll(/from\s+["']([^"']+)["']/g)].map((m) => m[1]);
      for (const s of specifiers) {
        expect(s === "zod" || s!.startsWith("./"), `${f} → ${s}`).toBe(true);
      }
    }
  });
});
