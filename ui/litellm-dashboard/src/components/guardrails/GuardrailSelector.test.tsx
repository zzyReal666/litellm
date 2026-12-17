import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as networking from "../networking";
import GuardrailSelector from "./GuardrailSelector";
import i18n from "@/lib/i18n";

vi.mock("../networking");

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: vi.fn().mockImplementation((query) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});

describe("GuardrailSelector", () => {
  const mockAccessToken = "test-token";
  const mockOnChange = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should load guardrails from API when component mounts", async () => {
    /**
     * Tests that the selector fetches guardrails from the API on mount.
     * This validates the core data loading functionality.
     */
    const mockGuardrails = [
      {
        guardrail_name: "pii-guard",
        litellm_params: { guardrail: "presidio", mode: "pre_call", default_on: false },
      },
      {
        guardrail_name: "content-filter",
        litellm_params: { guardrail: "lakera", mode: "post_call", default_on: true },
      },
    ];

    vi.mocked(networking.getGuardrailsList).mockResolvedValue({
      guardrails: mockGuardrails,
    });

    render(<GuardrailSelector accessToken={mockAccessToken} onChange={mockOnChange} value={[]} />);

    // Verify API was called with correct token
    await waitFor(() => {
      expect(networking.getGuardrailsList).toHaveBeenCalledWith(mockAccessToken);
    });
  });
});

describe("GuardrailSelector localization", () => {
  it("renders the Chinese placeholder", async () => {
    vi.mocked(networking.getGuardrailsList).mockResolvedValue({ guardrails: [] });
    await i18n.changeLanguage("zh-CN");
    try {
      render(<GuardrailSelector accessToken="test-token" onChange={vi.fn()} value={[]} />);
      expect(await screen.findByPlaceholderText("选择护栏")).toBeInTheDocument();
    } finally {
      cleanup();
      await i18n.changeLanguage("en");
    }
  });
});
