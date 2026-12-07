import { afterEach, beforeEach, describe, expect, it } from "vitest";

import i18n from "@/lib/i18n";
import { modelLabel } from "./modelLabels";

describe("modelLabel", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("en");
  });

  afterEach(async () => {
    await i18n.changeLanguage("en");
  });

  it("translates the model sentinel values instead of leaking them", () => {
    expect(modelLabel("all-proxy-models")).toBe("All Proxy Models");
    expect(modelLabel("no-default-models")).toBe("No Default Models");
    expect(modelLabel("all-team-models")).toBe("All Team Models");
  });

  it("translates a provider wildcard into a human-readable label", () => {
    expect(modelLabel("openai/*")).toBe("All Openai models");
    expect(modelLabel("anthropic/*")).toBe("All Anthropic models");
  });

  it("leaves concrete model ids untouched", () => {
    expect(modelLabel("gpt-4o")).toBe("gpt-4o");
    expect(modelLabel("claude-sonnet-4")).toBe("claude-sonnet-4");
    expect(modelLabel("")).toBe("");
  });

  it("renders the Chinese labels when the language is zh-CN", async () => {
    await i18n.changeLanguage("zh-CN");

    expect(modelLabel("all-proxy-models")).toBe("所有代理模型");
    expect(modelLabel("no-default-models")).toBe("无默认模型");
    expect(modelLabel("all-team-models")).toBe("所有团队模型");
    expect(modelLabel("openai/*")).toBe("所有 Openai 模型");
    expect(modelLabel("gpt-4o")).toBe("gpt-4o");
  });
});
