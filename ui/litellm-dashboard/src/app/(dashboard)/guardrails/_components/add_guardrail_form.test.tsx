import React from "react";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { renderWithProviders } from "@/../tests/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AddGuardrailForm from "./add_guardrail_form";

vi.mock("@/components/networking", () => ({
  createGuardrailCall: vi.fn(),
  getGuardrailProviderSpecificParams: vi.fn().mockResolvedValue({}),
  getGuardrailUISettings: vi.fn().mockResolvedValue({ supported_modes: ["pre_call", "post_call", "post_mcp_call"] }),
  modelAvailableCall: vi.fn().mockResolvedValue({ data: [] }),
}));

const renderForm = () => {
  const onClose = vi.fn();
  renderWithProviders(<AddGuardrailForm visible={true} onClose={onClose} accessToken={null} onSuccess={vi.fn()} />);
  return { onClose };
};

describe("AddGuardrailForm close behavior", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("does not close when the user clicks outside the modal on the mask", () => {
    const { onClose } = renderForm();
    expect(screen.getByText("Create guardrail")).toBeInTheDocument();

    const backdrop = document.querySelector('[data-slot="dialog-overlay"]') as HTMLElement;
    expect(backdrop).toBeTruthy();
    fireEvent.mouseDown(backdrop);
    fireEvent.mouseUp(backdrop);
    fireEvent.click(backdrop);

    expect(onClose).not.toHaveBeenCalled();
  });

  it("closes when the user clicks the explicit close button", () => {
    const { onClose } = renderForm();
    fireEvent.click(screen.getByRole("button", { name: "✕" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("AddGuardrailForm required-field validation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("blocks the next step and shows per-field messages for empty required fields", async () => {
    renderForm();

    fireEvent.click(screen.getByRole("button", { name: "Next" }));

    expect(await screen.findByText("Please enter a guardrail name")).toBeInTheDocument();
    expect(screen.getByText("Please select a provider")).toBeInTheDocument();
    expect(screen.getByLabelText("Guardrail Provider")).toBeInTheDocument();
  });

  it("rejects a guardrail name longer than 32 characters", async () => {
    renderForm();

    fireEvent.change(screen.getByLabelText("Guardrail Name"), { target: { value: "g".repeat(65) } });
    fireEvent.click(screen.getByRole("button", { name: "Next" }));

    expect(await screen.findByText(/32 characters max/)).toBeInTheDocument();
  });

  it("drops the required error as soon as a valid value is typed, without waiting for blur", async () => {
    renderForm();

    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("Please enter a guardrail name")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Guardrail Name"), { target: { value: "qa-guardrail" } });

    await waitFor(() => expect(screen.queryByText("Please enter a guardrail name")).not.toBeInTheDocument());
  });
});

describe("AddGuardrailForm provider options", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders provider options with logos from the bundled guardrail logo map", async () => {
    renderForm();
    fireEvent.mouseDown(screen.getByLabelText("Guardrail Provider"));

    const logo = await screen.findByAltText("Presidio PII logo");
    expect(logo).toHaveAttribute("src", expect.stringContaining("microsoft_azure.svg"));
  });
});
