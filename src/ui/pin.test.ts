import { describe, expect, it } from "vitest";
import { checkPin, createPinRecord, isPin, lockoutMs } from "./pin";

describe("PIN", () => {
  it("özet saklanır; doğru PIN geçer, yanlışı ve biçimsizi geçmez", async () => {
    const rec = await createPinRecord("482915", 6, 1_000);
    expect(JSON.stringify(rec)).not.toContain("482915");
    expect(await checkPin("482915", rec)).toBe(true);
    expect(await checkPin("482916", rec)).toBe(false);
    expect(await checkPin("4829", rec)).toBe(false);
    expect(await checkPin("48291a", rec)).toBe(false);
  });

  it("aynı PIN her seferinde farklı tuzla saklanır", async () => {
    const a = await createPinRecord("1234", 4, 1_000);
    const b = await createPinRecord("1234", 4, 1_000);
    expect(a.salt).not.toBe(b.salt);
    expect(a.hash).not.toBe(b.hash);
  });

  it("yalnızca istenen uzunlukta rakam", async () => {
    expect(isPin("1234", 4)).toBe(true);
    expect(isPin("123456", 4)).toBe(false);
    expect(isPin("12 4", 4)).toBe(false);
    await expect(createPinRecord("12a4", 4)).rejects.toThrow();
  });

  it("yanlış denemelerde bekleme büyür, sınırlıdır", () => {
    expect(lockoutMs(4)).toBe(0);
    expect(lockoutMs(5)).toBe(30_000);
    expect(lockoutMs(9)).toBe(30_000);
    expect(lockoutMs(10)).toBe(60_000);
    expect(lockoutMs(15)).toBe(120_000);
    expect(lockoutMs(100)).toBe(15 * 60_000);
  });
});
