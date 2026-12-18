import { describe, expect, it } from "vitest";
import { reminders } from "./reminders";

describe("hatırlatmalar", () => {
  const base = { today: "2026-12-17", hasAccountActivity: true, lastSnapshot: "2026-11-30", goldGrams: 0, lastGoldPrice: null };

  it("geçen ayın sonu bir bakiye girişiyle kapsanıyorsa bakiye istenmez", () => {
    expect(reminders(base)).toEqual([]);
    expect(reminders({ ...base, lastSnapshot: "2026-12-02" })).toEqual([]);
  });

  it("geçen ay sonundan önceki son giriş ya da hiç giriş yoksa bakiye istenir", () => {
    expect(reminders({ ...base, lastSnapshot: "2026-11-20" })).toEqual([{ kind: "balance", lastDate: "2026-11-20", days: 27 }]);
    expect(reminders({ ...base, lastSnapshot: null })).toEqual([{ kind: "balance", lastDate: null, days: null }]);
    expect(reminders({ ...base, lastSnapshot: null, hasAccountActivity: false })).toEqual([]);
  });

  it("altın varken fiyat 14 günden eskiyse ya da hiç yoksa fiyat istenir", () => {
    expect(reminders({ ...base, goldGrams: 10, lastGoldPrice: "2026-12-04" })).toEqual([]);
    expect(reminders({ ...base, goldGrams: 10, lastGoldPrice: "2026-12-03" })).toEqual([{ kind: "goldPrice", lastDate: "2026-12-03", days: 14 }]);
    expect(reminders({ ...base, goldGrams: 10 })).toEqual([{ kind: "goldPrice", lastDate: null, days: null }]);
    expect(reminders({ ...base, goldGrams: 0, lastGoldPrice: "2026-01-01" })).toEqual([]);
  });
});
