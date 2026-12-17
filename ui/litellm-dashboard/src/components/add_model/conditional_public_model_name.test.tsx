import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import React, { useEffect, useRef } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { describe, expect, it } from "vitest";
import { MountedFormHost } from "../../../tests/mounted-form-host";
import type { MountedFormValues } from "../common_components/MountedFormField";
import ConditionalPublicModelName from "./conditional_public_model_name";

const WRITE_BUDGET = 20;

const LoopGuard: React.FC = () => {
  const form = useFormContext<MountedFormValues>();
  const mappings = useWatch({ control: form.control, name: "model_mappings" });
  const writes = useRef(0);

  useEffect(() => {
    writes.current += 1;
    if (writes.current > WRITE_BUDGET) {
      throw new Error(`model_mappings changed ${WRITE_BUDGET}+ times: the mapping effects are looping`);
    }
  }, [mappings]);

  return null;
};

describe("ConditionalPublicModelName", () => {
  it("should render", () => {
    render(
      <MountedFormHost
        defaultValues={{
          model: ["gpt-4"],
          model_mappings: [
            {
              public_name: "gpt-4",
              litellm_model: "gpt-4",
            },
          ],
        }}
      >
        <ConditionalPublicModelName />
      </MountedFormHost>,
    );

    expect(screen.getByText("Model Mappings")).toBeInTheDocument();
    expect(screen.getByText("Public Model Name")).toBeInTheDocument();
    expect(screen.getByText("LiteLLM Model Name")).toBeInTheDocument();
  });

  it("settles after rewriting the custom placeholder mapping to the entered model name", () => {
    render(
      <MountedFormHost
        defaultValues={{
          model: ["custom"],
          custom_model_name: "my-custom-model",
          model_mappings: [
            {
              public_name: "custom",
              litellm_model: "custom",
            },
          ],
        }}
      >
        <ConditionalPublicModelName />
        <LoopGuard />
      </MountedFormHost>,
    );

    expect(screen.getByDisplayValue("my-custom-model")).toBeInTheDocument();
    expect(screen.getByText("my-custom-model")).toBeInTheDocument();
    expect(screen.queryByDisplayValue("custom")).not.toBeInTheDocument();
  });

  it("clears the public-name validation error as soon as the name is typed", async () => {
    const user = userEvent.setup();
    const SubmitProbe: React.FC = () => {
      const form = useFormContext<MountedFormValues>();
      return (
        <div>
          <button type="button" onClick={form.handleSubmit(() => undefined)}>
            submit
          </button>
          <span data-testid="public-name-error">{form.formState.errors.model_mappings?.message ?? ""}</span>
        </div>
      );
    };

    render(
      <MountedFormHost
        defaultValues={{
          model: ["gpt-4"],
          model_mappings: [{ public_name: "", litellm_model: "gpt-4" }],
        }}
      >
        <ConditionalPublicModelName />
        <SubmitProbe />
      </MountedFormHost>,
    );

    await user.click(screen.getByRole("button", { name: "submit" }));
    await waitFor(() =>
      expect(screen.getByTestId("public-name-error")).toHaveTextContent(/public names/),
    );

    await user.type(screen.getAllByRole("textbox")[0], "gpt-4");

    expect(screen.getByTestId("public-name-error")).toHaveTextContent("");
  });

  it("clears the stale mapping-required error once the public model name is filled", async () => {
    const user = userEvent.setup();
    const Probe: React.FC = () => {
      const form = useFormContext<MountedFormValues>();
      const message = form.formState.errors.model_mappings?.message;
      return (
        <div>
          <input
            aria-label="public name"
            onChange={(event) => form.setValue("custom_model_name", event.target.value)}
          />
          <button
            type="button"
            onClick={() => form.setError("model_mappings", { message: "At least one model mapping required" })}
          >
            set error
          </button>
          <span data-testid="mapping-error">{message ? String(message) : ""}</span>
        </div>
      );
    };

    render(
      <MountedFormHost
        defaultValues={{
          model: ["custom"],
          custom_model_name: "",
          model_mappings: [{ public_name: "custom", litellm_model: "custom" }],
        }}
      >
        <ConditionalPublicModelName />
        <Probe />
      </MountedFormHost>,
    );

    await user.click(screen.getByRole("button", { name: "set error" }));
    expect(screen.getByTestId("mapping-error")).toHaveTextContent("At least one model mapping required");

    await user.type(screen.getByLabelText("public name"), "my-custom-model");

    await waitFor(() => expect(screen.getByTestId("mapping-error")).toHaveTextContent(""));
  });

  it("keeps the public name input focused across keystrokes", async () => {
    const user = userEvent.setup();
    render(
      <MountedFormHost
        defaultValues={{
          model: ["gpt-4"],
          model_mappings: [{ public_name: "gpt-4", litellm_model: "gpt-4" }],
        }}
      >
        <ConditionalPublicModelName />
      </MountedFormHost>,
    );

    const input = screen.getByDisplayValue("gpt-4");
    await user.type(input, "-prod");

    expect(input).toHaveValue("gpt-4-prod");
    expect(input).toHaveFocus();
  });
});
