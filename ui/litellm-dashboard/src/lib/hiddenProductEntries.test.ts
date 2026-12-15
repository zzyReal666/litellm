import { describe, expect, it } from "vitest";

import { HIDDEN_GUARDRAIL_MODES, isGuardrailModeHidden, visibleGuardrailModes } from "./hiddenProductEntries";
import { MODE_OPTIONS } from "@/app/(dashboard)/guardrails/_components/custom_code/custom_code_catalog";

describe("hidden guardrail modes", () => {
  it("temporarily hides the post MCP call hook only", () => {
    expect([...HIDDEN_GUARDRAIL_MODES]).toEqual(["post_mcp_call"]);
    expect(isGuardrailModeHidden("post_mcp_call")).toBe(true);
    expect(isGuardrailModeHidden("pre_mcp_call")).toBe(false);
    expect(isGuardrailModeHidden("post_call")).toBe(false);
  });

  it("drops hidden modes from a mode list without disturbing the rest", () => {
    expect(visibleGuardrailModes(["pre_call", "post_mcp_call", "post_call"])).toEqual(["pre_call", "post_call"]);
  });

  it("keeps the hidden mode out of the custom code mode options", () => {
    expect(MODE_OPTIONS.map((option) => option.value)).not.toContain("post_mcp_call");
    expect(MODE_OPTIONS.map((option) => option.value)).toContain("pre_mcp_call");
  });
});
