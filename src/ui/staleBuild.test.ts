import { describe, expect, it, vi } from "vitest";
import { isChunkLoadError, reloadOnce } from "./staleBuild";

describe("eski sürüm parçası", () => {
  it("tarayıcıların modül yükleme hatalarını tanır, diğerlerini tanımaz", () => {
    expect(isChunkLoadError(new TypeError("Importing a module script failed."))).toBe(true); // Safari
    expect(isChunkLoadError(new TypeError("Failed to fetch dynamically imported module: https://x/assets/varliklar-kwVjb5CT.js"))).toBe(true);
    expect(isChunkLoadError(new TypeError("error loading dynamically imported module"))).toBe(true); // Firefox
    expect(isChunkLoadError("'text/html' is not a valid JavaScript MIME type.")).toBe(true);
    expect(isChunkLoadError(new Error("Gelecek tarihli kayıt girilemez."))).toBe(false);
    expect(isChunkLoadError(undefined)).toBe(false);
  });

  it("kısa sürede ikinci kez yenilemez", () => {
    const store = new Map<string, string>();
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    const reload = vi.fn();
    expect(reloadOnce(1_000_000, storage, reload)).toBe(true);
    expect(reloadOnce(1_005_000, storage, reload)).toBe(false);
    expect(reloadOnce(1_020_000, storage, reload)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
  });
});
