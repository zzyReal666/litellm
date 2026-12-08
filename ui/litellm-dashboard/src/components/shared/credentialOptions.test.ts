import { describe, expect, it } from "vitest";

import type { CredentialItem } from "@/components/networking";

import {
  credentialLabel,
  credentialLabelsByName,
  credentialOptions,
  NO_CREDENTIAL_OPTION,
  toCredentialOption,
} from "./credentialOptions";

const credential = (credential_name: string, display_name?: string | null): CredentialItem => ({
  credential_name,
  display_name,
  credential_values: {},
  credential_info: {},
});

describe("credentialOptions", () => {
  it("lists only real credentials by default so the picker clears through its clear button", () => {
    expect(credentialOptions([])).toEqual([]);
    expect(NO_CREDENTIAL_OPTION.value).toBe("");
  });

  it("can still prepend the None option for callers that need it", () => {
    const options = credentialOptions([credential("a")], { includeNone: true });
    expect(options.map((option) => option.value)).toEqual(["", "a"]);
  });

  it("shows the display name as the label and keeps the credential name as value and sublabel", () => {
    expect(toCredentialOption(credential("openai-main", "Prod OpenAI"))).toEqual({
      label: "Prod OpenAI",
      value: "openai-main",
      sublabel: "openai-main",
    });
  });

  it.each([null, undefined, ""])("falls back to the credential name when the display name is %s", (displayName) => {
    expect(toCredentialOption(credential("plain", displayName))).toEqual({
      label: "plain",
      value: "plain",
      sublabel: undefined,
    });
    expect(credentialLabel(credential("plain", displayName))).toBe("plain");
  });

  it("maps every credential in order", () => {
    const options = credentialOptions([credential("a"), credential("b", "Bee")]);
    expect(options.map((option) => option.value)).toEqual(["a", "b"]);
    expect(options.map((option) => option.label)).toEqual(["a", "Bee"]);
  });

  it("indexes labels by credential name", () => {
    const labels = credentialLabelsByName([credential("a"), credential("b", "Bee")]);
    expect([...labels.entries()]).toEqual([
      ["a", "a"],
      ["b", "Bee"],
    ]);
  });
});
