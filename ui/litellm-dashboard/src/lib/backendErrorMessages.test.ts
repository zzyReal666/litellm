import { describe, expect, it } from "vitest";
import i18n from "@/lib/i18n";
import { localizeBackendMessage } from "./backendErrorMessages";

describe("localizeBackendMessage", () => {
  it("explains an over-limit key RPM allocation in Chinese with every number", async () => {
    await i18n.changeLanguage("zh-CN");
    const message = localizeBackendMessage(
      "Allocated RPM limit=1100 + Key RPM limit=1000 is greater than team RPM limit=2000",
    );

    expect(message).toContain("密钥 RPM 上限超出团队限制");
    expect(message).toContain("已分配 1100");
    expect(message).toContain("本次 1000");
    expect(message).toContain("= 2100");
    expect(message).toContain("团队 RPM 上限为 2000");
    expect(message).toContain("超出 100");
    expect(message).not.toContain("Allocated");
  });

  it("localizes team TPM allocations against an organization limit", async () => {
    await i18n.changeLanguage("zh-CN");
    const message = localizeBackendMessage(
      "Allocated TPM limit=9000 + Team TPM limit=2000 is greater than organization TPM limit=10000",
    );

    expect(message).toContain("团队 TPM 上限超出组织限制");
    expect(message).toContain("超出 1000");
  });

  it("leaves unrelated backend messages untouched", () => {
    expect(localizeBackendMessage("Model not found")).toBe("Model not found");
  });
});
