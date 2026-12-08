import { act, fireEvent, render, waitFor, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MountedFormHost } from "../../../tests/mounted-form-host";
import AdvancedSettings from "./advanced_settings";

const mockUsePtuCostAttributionEnabled = vi.fn();

vi.mock("@/app/(dashboard)/hooks/uiSettings/usePtuCostAttributionEnabled", () => ({
  usePtuCostAttributionEnabled: () => mockUsePtuCostAttributionEnabled(),
}));

const PTU_LABELS = ["PTU Count", "Calculated Cost per PTU / Hour (CNY)", "PTU Effective From (UTC)"];

const renderAdvancedSettings = () =>
  render(
    <MountedFormHost>
      <AdvancedSettings
        showAdvancedSettings={true}
        setShowAdvancedSettings={() => {}}
        guardrailsList={[]}
        tagsList={{}}
        accessToken="test-token"
      />
    </MountedFormHost>,
  );

describe("AdvancedSettings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUsePtuCostAttributionEnabled.mockReturnValue(false);
  });

  it("should render", () => {
    renderAdvancedSettings();
  });

  it("should render tags list", async () => {
    renderAdvancedSettings();
    fireEvent.click(screen.getByText("Advanced Settings"));
    await waitFor(() => {
      expect(screen.getByText("Tags")).toBeInTheDocument();
    });
  });

  it("should render the litellm params", async () => {
    renderAdvancedSettings();
    act(() => {
      fireEvent.click(screen.getByText("Advanced Settings"));
    });
    await waitFor(() => {
      expect(screen.getByText("LiteLLM Params")).toBeInTheDocument();
    });
  });

  it("hides every PTU field when PTU cost attribution is disabled", async () => {
    renderAdvancedSettings();
    act(() => {
      fireEvent.click(screen.getByText("Advanced Settings"));
    });
    await waitFor(() => {
      expect(screen.getByText("Tags")).toBeInTheDocument();
    });

    for (const label of PTU_LABELS) {
      expect(screen.queryByText(label)).not.toBeInTheDocument();
    }
    expect(screen.queryByText("PTU Effective To (UTC)")).not.toBeInTheDocument();
  });

  it("shows every PTU field when PTU cost attribution is enabled", async () => {
    mockUsePtuCostAttributionEnabled.mockReturnValue(true);
    renderAdvancedSettings();
    act(() => {
      fireEvent.click(screen.getByText("Advanced Settings"));
    });

    await waitFor(() => {
      expect(screen.getByText("PTU Count")).toBeInTheDocument();
    });
    for (const label of PTU_LABELS) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    expect(screen.getByText("PTU Effective To (UTC)")).toBeInTheDocument();
  });

  it("caps the PTU count input at ten integer digits", async () => {
    mockUsePtuCostAttributionEnabled.mockReturnValue(true);
    renderAdvancedSettings();
    fireEvent.click(screen.getByText("Advanced Settings"));

    const input = (await screen.findByLabelText(/PTU Count/)) as HTMLInputElement;
    fireEvent.change(input, { target: { value: "123456789012345" } });

    expect(input.value).toBe("1234567890");
  });

  it("caps custom pricing inputs at ten integer digits and six decimals", async () => {
    renderAdvancedSettings();
    fireEvent.click(screen.getByText("Advanced Settings"));
    fireEvent.click(screen.getByRole("switch", { name: "Custom Pricing" }));

    const input = (await screen.findByLabelText("Input Cost (per 1M tokens)")) as HTMLInputElement;
    fireEvent.change(input, { target: { value: "1234567890123.123456789" } });

    expect(input.value).toBe("1234567890.123456");
  });

  it("rejects a custom pricing input above the amount range", async () => {
    renderAdvancedSettings();
    fireEvent.click(screen.getByText("Advanced Settings"));
    fireEvent.click(screen.getByRole("switch", { name: "Custom Pricing" }));

    const input = await screen.findByLabelText("Input Cost (per 1M tokens)");
    fireEvent.change(input, { target: { value: "9999999999" } });

    expect(await screen.findByText(/Enter an amount from 0 to 1000000000/)).toBeInTheDocument();
  });

  it("accepts a custom pricing input on the amount boundary after an invalid one", async () => {
    renderAdvancedSettings();
    fireEvent.click(screen.getByText("Advanced Settings"));
    fireEvent.click(screen.getByRole("switch", { name: "Custom Pricing" }));

    const input = await screen.findByLabelText("Input Cost (per 1M tokens)");
    fireEvent.change(input, { target: { value: "1000000001" } });
    expect(await screen.findByText(/Enter an amount from 0 to 1000000000/)).toBeInTheDocument();

    fireEvent.change(input, { target: { value: "1000000000" } });
    await waitFor(() => {
      expect(screen.queryByText(/Enter an amount from 0 to 1000000000/)).not.toBeInTheDocument();
    });
  });
});
