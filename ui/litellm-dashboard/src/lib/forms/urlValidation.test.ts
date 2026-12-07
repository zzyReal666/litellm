import { describe, expect, it } from "vitest";

import { isValidUrl, MAX_URL_LENGTH } from "./urlValidation";

describe("isValidUrl", () => {
  it.each([
    "https://guard.example.com/v1/check",
    "http://localhost:4000",
    "www.example.com",
    "//example.com",
    "https://127.0.0.1:8080/path?q=1",
    "https://user:pass@example.com",
    "http://10.0.0.5:8000",
    "https://guardrail.internal/check",
  ])("accepts %s", (value) => {
    expect(isValidUrl(value)).toBe(true);
  });

  it.each(["http://headroom:8787", "http://headroom:8787/v1/check", "http://my-guardrail", "www.headroom"])(
    "accepts single-label hostnames such as container service names: %s",
    (value) => {
      expect(isValidUrl(value)).toBe(true);
    },
  );

  it.each(["example.com", "", "not a url", "https://", "ftp:/example.com", "http://exa mple.com", "http://"])(
    "rejects %s",
    (value) => {
      expect(isValidUrl(value)).toBe(false);
    },
  );

  it("rejects a url longer than the 2048 characters antd allows", () => {
    const long = `https://example.com/${"a".repeat(MAX_URL_LENGTH)}`;
    expect(isValidUrl(long)).toBe(false);
  });
});
