import { fireEvent, render, screen } from "@testing-library/react";
import userEvent, { PointerEventsCheckLevel } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { CredentialItem } from "@/components/networking";

import ModelInfoEditForm, { toModelEditFormValues } from "./ModelInfoEditForm";

vi.mock("@/components/networking", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/components/networking")>();
  return {
    ...actual,
    vectorStoreListCall: vi.fn().mockResolvedValue({ data: [] }),
  };
});

const credentialsList: CredentialItem[] = [
  {
    credential_name: "openai-main",
    display_name: "Main OpenAI",
    credential_values: {},
    credential_info: { custom_llm_provider: "openai" },
  },
];

const renderForm = ({
  onSubmit = vi.fn().mockResolvedValue(undefined),
  isEditing = true,
  litellmParams = { model: "gpt-4o" } as Record<string, unknown>,
  ptuEnabled = false,
  modelInfo = {} as Record<string, unknown>,
  staleModelInfo = {} as Record<string, unknown>,
} = {}) =>
  render(
    <ModelInfoEditForm
      localModelData={{
        model_name: "gpt-4o",
        litellm_params: litellmParams,
        model_info: modelInfo,
      }}
      modelData={{ model_info: staleModelInfo }}
      teamAlias={null}
      accessToken="test-token"
      isEditing={isEditing}
      isSaving={false}
      isWildcardModel={false}
      ptuCostAttributionEnabled={ptuEnabled}
      showCacheControl={false}
      setShowCacheControl={vi.fn()}
      onCancel={vi.fn()}
      onSubmit={onSubmit}
      modelAccessGroups={[]}
      guardrailsList={[]}
      tagsList={{}}
      credentialsList={credentialsList}
      healthCheckModelOptions={[]}
      teams={[]}
    />,
  );

describe("required and optional markers", () => {
  it("marks required fields for assistive tech and labels optional fields", () => {
    renderForm();

    const modelName = screen.getByPlaceholderText("Enter model name");
    const litellmModelName = screen.getByPlaceholderText("Enter LiteLLM model name");
    expect(modelName).toHaveAttribute("aria-required", "true");
    expect(litellmModelName).toHaveAttribute("aria-required", "true");

    expect(screen.getByText("Model Name").closest("p,label")).toHaveTextContent("*");
    expect(screen.getAllByText("Optional").length).toBeGreaterThan(0);
  });

  it("focuses the first invalid field when submit is blocked", async () => {
    const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
    renderForm();

    const modelName = screen.getByPlaceholderText("Enter model name");
    await user.clear(modelName);
    await user.click(screen.getByRole("button", { name: /save changes/i }));

    await vi.waitFor(() => expect(modelName).toHaveFocus());
  });
});

describe("ModelInfoEditForm existing-credentials picker", () => {
  it("shows the display name beside the credential name, searches by it, and submits the name", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
    renderForm({ onSubmit });

    const picker = await screen.findByPlaceholderText("Select or search for existing credentials");
    await user.click(picker);

    const option = await screen.findByRole("option", { name: /openai-main/ });
    expect(option).toHaveTextContent("openai-main");
    expect(option).toHaveTextContent("Main OpenAI");

    await user.type(picker, "main openai");
    await user.click(await screen.findByRole("option", { name: /openai-main/ }));
    await user.click(screen.getByRole("button", { name: /save changes/i }));

    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0].litellm_credential_name).toBe("openai-main");
  });

  it("keeps the attached credential when the search text is emptied and clears through the clear button", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
    renderForm({ onSubmit, litellmParams: { model: "gpt-4o", litellm_credential_name: "openai-main" } });

    const picker = await screen.findByPlaceholderText("Select or search for existing credentials");
    expect(picker).toHaveValue("Main OpenAI");
    await user.clear(picker);
    await user.tab();
    await user.click(screen.getByRole("button", { name: /save changes/i }));
    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].litellm_credential_name).toBe("openai-main");

    await user.click(await screen.findByRole("button", { name: /clear/i }));
    await user.click(screen.getByRole("button", { name: /save changes/i }));
    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(2));
    expect(onSubmit.mock.calls[1][0].litellm_credential_name).toBeNull();
  });

  it("shows the attached credential's display name with its credential name beneath when not editing", () => {
    renderForm({ isEditing: false, litellmParams: { model: "gpt-4o", litellm_credential_name: "openai-main" } });

    expect(screen.getByText("Main OpenAI")).toBeInTheDocument();
    expect(screen.getByText("openai-main")).toBeInTheDocument();
  });

  it("shows the selected credential's name under the picker only when its label differs", async () => {
    const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
    renderForm({ litellmParams: { model: "gpt-4o", litellm_credential_name: "openai-main" } });

    const picker = await screen.findByPlaceholderText("Select or search for existing credentials");
    expect(picker).toHaveValue("Main OpenAI");
    expect(screen.getByText("openai-main")).toBeInTheDocument();

    await user.click(await screen.findByRole("button", { name: /clear/i }));
    expect(screen.queryByText("openai-main")).not.toBeInTheDocument();
  });

  it("falls back to the credential name, then Manual, when not editing", () => {
    const { unmount } = renderForm({
      isEditing: false,
      litellmParams: { model: "gpt-4o", litellm_credential_name: "not-listed" },
    });
    expect(screen.getAllByText("not-listed")).toHaveLength(1);
    unmount();

    renderForm({ isEditing: false });
    expect(screen.getByText("Manual")).toBeInTheDocument();
  });
});

describe("numeric input bounds", () => {
  const typeInto = (placeholder: string, value: string): HTMLInputElement => {
    const input = screen.getByPlaceholderText(placeholder);
    fireEvent.change(input, { target: { value } });
    return input as HTMLInputElement;
  };

  it("caps each rate limit field at its own digit limit", () => {
    renderForm();
    expect(typeInto("Enter TPM", "123456789012345").value).toBe("12345678901");
    expect(typeInto("Enter RPM", "123456789012345").value).toBe("1234567");
    expect(typeInto("Enter max retries", "123456789012345").value).toBe("123");
  });

  it("caps timeout fields at the timeout digit limit", () => {
    renderForm();
    expect(typeInto("Enter timeout", "123456789012345").value).toBe("1234");
    expect(typeInto("Enter stream timeout", "123456789012345").value).toBe("1234");
  });

  it("caps money fields at ten integer digits and six decimals", () => {
    renderForm();
    expect(typeInto("Enter input cost", "1234567890123.123456789").value).toBe("1234.123456");
    expect(typeInto("Enter output cost", "1.123456789").value).toBe("1.123456");
  });

  it("caps the PTU count and PTU rate fields", () => {
    renderForm({ ptuEnabled: true });
    expect(typeInto("e.g. 15", "123456789012345").value).toBe("1234567890");
    expect(typeInto("e.g. 2.00", "1234567890123.123456789").value).toBe("1234567890.123456");
  });

  it("rejects a retry count above the range and blocks saving it", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
    renderForm({ onSubmit });

    typeInto("Enter max retries", "999");
    await user.click(screen.getByRole("button", { name: /save changes/i }));

    expect(await screen.findByText(/Enter a whole number from 0 to 100 for max retries/)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("rejects a non-integral retry count", async () => {
    const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
    renderForm();

    expect(typeInto("Enter max retries", "1.5").value).toBe("1.5");
    await user.click(screen.getByRole("button", { name: /save changes/i }));

    expect(await screen.findByText(/Enter a whole number from 0 to 100 for max retries/)).toBeInTheDocument();
  });

  it.each([
    ["Enter TPM", "tpm", "10000000001", /Enter a whole number from 0 to 10000000000 for TPM/],
    ["Enter RPM", "rpm", "1000001", /Enter a whole number from 0 to 1000000 for RPM/],
    ["Enter max retries", "max_retries", "101", /Enter a whole number from 0 to 100 for max retries/],
  ] as const)("rejects %s above its bound and blocks saving", async (placeholder, field, value, message) => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
    renderForm({ onSubmit });

    expect(typeInto(placeholder, value).value).toBe(value);
    await user.click(screen.getByRole("button", { name: /save changes/i }));

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it.each([
    ["Enter TPM", "tpm", "10000000000"],
    ["Enter RPM", "rpm", "1000000"],
    ["Enter max retries", "max_retries", "100"],
  ] as const)("accepts the %s boundary value and saves it", async (placeholder, field, value) => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
    renderForm({ onSubmit });

    expect(typeInto(placeholder, value).value).toBe(value);
    await user.click(screen.getByRole("button", { name: /save changes/i }));

    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0][field]).toBe(value);
  });

  it("shows the range error while typing, before saving", async () => {
    renderForm();

    typeInto("Enter TPM", "10000000001");

    expect(await screen.findByText(/Enter a whole number from 0 to 10000000000 for TPM/)).toBeInTheDocument();
  });

  it("rejects a timeout above one day", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
    renderForm({ onSubmit });

    typeInto("Enter timeout", "1001");
    await user.click(screen.getByRole("button", { name: /save changes/i }));

    expect(await screen.findByText(/Enter whole seconds from 0 to 1000/)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("rejects a cost above the amount range", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
    renderForm({ onSubmit });

    expect(typeInto("Enter input cost", "1001").value).toBe("1001");
    await user.click(screen.getByRole("button", { name: /save changes/i }));
    expect(await screen.findByText(/Enter an amount from 0 to 1000/)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe("model price and timeout bounds", () => {
  const typeInto = (placeholder: string, value: string): HTMLInputElement => {
    const input = screen.getByPlaceholderText(placeholder);
    fireEvent.change(input, { target: { value } });
    return input as HTMLInputElement;
  };

  it("accepts the price and timeout boundary values", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
    renderForm({ onSubmit });

    typeInto("Enter input cost", "1000");
    typeInto("Enter timeout", "1000");
    await user.click(screen.getByRole("button", { name: /save changes/i }));

    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].input_cost).toBe("1000");
    expect(onSubmit.mock.calls[0][0].timeout).toBe("1000");
  });

  it("shows the timeout range error for a stored timeout above the cap instead of silently blocking submit", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
    renderForm({ onSubmit, litellmParams: { model: "gpt-4o", timeout: 3600 } });

    await user.click(screen.getByRole("button", { name: /save changes/i }));

    expect(await screen.findByText(/Enter whole seconds from 0 to 1000/)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("rejects a price one above the cap", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
    renderForm({ onSubmit });

    typeInto("Enter output cost", "1001");
    await user.click(screen.getByRole("button", { name: /save changes/i }));

    expect(await screen.findByText(/Enter an amount from 0 to 1000/)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe("toModelEditFormValues pricing precision", () => {
  it("rounds per-million token prices instead of keeping float tails", () => {
    const values = toModelEditFormValues(
      {
        model_name: "gpt-4",
        litellm_model_name: "openai/gpt-4",
        litellm_params: { model: "openai/gpt-4", input_cost_per_token: 2e-7, output_cost_per_token: 8e-7 },
        model_info: {},
      },
      false,
    );

    expect(values.input_cost).toBe(0.2);
    expect(values.output_cost).toBe(0.8);
  });
});

describe("model info JSON editing", () => {
  it("seeds the editor from localModelData instead of the stale modelData snapshot", () => {
    renderForm({ modelInfo: { mode: "evaluation", custom: 1 }, staleModelInfo: { mode: "chat" } });

    const textarea = screen.getByDisplayValue(/"mode": "evaluation"/);

    expect(textarea).toBeInTheDocument();
    expect(screen.queryByDisplayValue(/"mode": "chat"/)).not.toBeInTheDocument();
  });

  it("submits the edited model info JSON", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
    renderForm({ onSubmit, modelInfo: { mode: "chat" } });

    const textarea = screen.getByDisplayValue(/"mode": "chat"/);
    await user.clear(textarea);
    await user.type(textarea, '{{"mode": "evaluation", "custom": 1}');
    await user.click(screen.getByRole("button", { name: /save changes/i }));

    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(JSON.parse(onSubmit.mock.calls[0][0].model_info)).toEqual({
      mode: "evaluation",
      custom: 1,
    });
  });
});
