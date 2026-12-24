import { afterEach, describe, expect, it, vi } from "vitest";

import i18n from "@/lib/i18n";

import i18n from "@/lib/i18n";
import { downloadBlob, exportFilename, localizeCsvHeaders } from "./utils";

describe("exportFilename", () => {
  it("composes entity, export type, range and format", () => {
    const name = exportFilename("team", "daily_with_keys", "csv", {
      from: new Date(2025, 0, 5),
      to: new Date(2025, 0, 31),
    });

    expect(name).toBe("team_usage_daily_with_keys_2025-01-05_2025-01-31.csv");
  });

  it("falls back to 'all' when a bound is missing", () => {
    expect(exportFilename("user", "daily_with_users", "json", { from: undefined, to: undefined })).toBe(
      "user_usage_daily_with_users_all_all.json",
    );
  });

  it("names the file in the UI language", async () => {
    await i18n.changeLanguage("zh-CN");
    try {
      expect(
        exportFilename("team", "daily_with_keys", "csv", {
          from: new Date(2025, 0, 5),
          to: new Date(2025, 0, 31),
        }),
      ).toBe("团队用量按密钥明细_2025-01-05_2025-01-31.csv");
      expect(exportFilename("user", "daily", "csv", { from: undefined, to: undefined })).toBe(
        "用户用量明细_全部_全部.csv",
      );
    } finally {
      await i18n.changeLanguage("en");
    }
  });
});

describe("downloadBlob", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("triggers an anchor click carrying the filename and revokes the object URL", () => {
    const click = vi.fn();
    const revoke = vi.fn();
    const anchor = { href: "", download: "", click, remove: vi.fn() };
    const createElement = vi.fn(() => anchor);
    const appendChild = vi.fn((node: unknown) => node);
    const removeChild = vi.fn((node: unknown) => node);
    const fakeURL = { ...URL, createObjectURL: vi.fn(() => "blob:mock"), revokeObjectURL: revoke };
    vi.stubGlobal("URL", fakeURL);
    vi.stubGlobal("window", { URL: fakeURL });
    vi.stubGlobal("document", {
      createElement,
      body: { appendChild, removeChild },
    });

    downloadBlob(new Blob(["data"]), "team_usage_daily_2025-01-01_2025-01-31.csv");

    expect(createElement).toHaveBeenCalledWith("a");
    expect(anchor.download).toBe("team_usage_daily_2025-01-01_2025-01-31.csv");
    expect(anchor.href).toBe("blob:mock");
    expect(click).toHaveBeenCalledOnce();
    expect(revoke).toHaveBeenCalledWith("blob:mock");
  });
});


describe("localizeCsvHeaders", () => {
  afterEach(async () => {
    await i18n.changeLanguage("en");
  });

  it("translates the header row and preserves the data rows", async () => {
    await i18n.changeLanguage("zh-CN");
    const csv = "date,entity_id,spend,api_requests\r\n2026-12-24,team-1,1.25,3\r\n";
    const localized = await localizeCsvHeaders(new Blob([csv]), "csv");
    expect(await localized.text()).toBe("日期,实体 ID,花费,请求数\r\n2026-12-24,team-1,1.25,3\r\n");
  });

  it("leaves non csv exports untouched", async () => {
    const json = new Blob(['{"date":"2026-12-24"}']);
    await expect(localizeCsvHeaders(json, "json")).resolves.toBe(json);
  });
});
