import { describe, expect, it } from "vitest";
import { manifestShortcuts, readShortcut, shortcutUrl } from "./shortcuts";

describe("ana ekran kısayolları", () => {
  it("adresten eylemi okur, bilinmeyeni yok sayar", () => {
    expect(readShortcut("?kisayol=harcama")).toBe("harcama");
    expect(readShortcut("?a=1&kisayol=bakiye")).toBe("bakiye");
    expect(readShortcut("?kisayol=sil")).toBeNull();
    expect(readShortcut("")).toBeNull();
  });

  it("manifest kısayolları kendi adreslerini açar", () => {
    const list = manifestShortcuts();
    expect(list[0]).toMatchObject({ name: "Harcama ekle", url: "/?kisayol=harcama" });
    for (const s of list) expect(readShortcut(new URL(s.url, "https://x").search)).not.toBeNull();
    expect(shortcutUrl("harcamalar")).toBe("/?kisayol=harcamalar");
  });
});
