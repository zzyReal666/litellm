import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "../../../tests/test-utils";
import EditMembership from "./EditMembership";

describe("EditMembership", () => {
  const mockOnCancel = vi.fn();
  const mockOnSubmit = vi.fn();

  const defaultConfig = {
    title: "Add Member",
    roleOptions: [
      { label: "Admin", value: "admin" },
      { label: "Member", value: "member" },
    ],
    defaultRole: "member",
    showEmail: true,
    showUserId: false,
  };

  it("should render", () => {
    renderWithProviders(
      <EditMembership
        visible={true}
        onCancel={mockOnCancel}
        onSubmit={mockOnSubmit}
        mode="add"
        config={defaultConfig}
      />,
    );

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toBeInTheDocument();
    expect(screen.getByLabelText("Role")).toBeInTheDocument();
  });

  it("should submit form data when adding a member", async () => {
    renderWithProviders(
      <EditMembership
        visible={true}
        onCancel={mockOnCancel}
        onSubmit={mockOnSubmit}
        mode="add"
        config={defaultConfig}
      />,
    );

    const emailInput = screen.getByPlaceholderText("user@example.com");
    const submitButton = screen.getByRole("button", { name: "Add Member" });

    act(() => {
      fireEvent.change(emailInput, { target: { value: "test@example.com" } });
    });

    await waitFor(() => {
      expect(emailInput).toHaveValue("test@example.com");
    });

    act(() => {
      fireEvent.click(submitButton);
    });

    await waitFor(() => {
      expect(mockOnSubmit).toHaveBeenCalledWith(
        expect.objectContaining({
          user_email: "test@example.com",
          role: "member",
        }),
      );
    });
  });
});

describe("EditMembership numeric validation", () => {
  const numericConfig = {
    title: "Add Member",
    roleOptions: [
      { label: "Admin", value: "admin" },
      { label: "Member", value: "member" },
    ],
    defaultRole: "member",
    showEmail: true,
    showUserId: false,
    additionalFields: [
      {
        name: "tpm_limit",
        label: "Team Member TPM Limit",
        type: "numerical" as const,
        step: 1,
        min: 0,
        validation: "rateLimit" as const,
      },
      {
        name: "max_budget_in_team",
        label: "Team Member Budget (CNY)",
        type: "numerical" as const,
        step: 0.01,
        min: 0,
        validation: "amount" as const,
      },
    ],
  };

  const renderNumericForm = (onSubmit = vi.fn()) => {
    renderWithProviders(
      <EditMembership visible={true} onCancel={vi.fn()} onSubmit={onSubmit} mode="add" config={numericConfig} />,
    );
    return onSubmit;
  };

  it("shows the whole-number error while an oversized TPM is still being typed", async () => {
    renderNumericForm();

    const tpm = screen.getByLabelText("Team Member TPM Limit");
    fireEvent.change(tpm, { target: { value: "11111111111" } });

    expect(await screen.findByText(/Enter a whole number from 0 to 1000000000/)).toBeInTheDocument();
    expect(tpm).toHaveValue(1111111111);
  });

  it("shows the amount range error for an over-limit member budget", async () => {
    renderNumericForm();

    fireEvent.change(screen.getByLabelText("Team Member Budget (CNY)"), { target: { value: "1000000001" } });

    expect(await screen.findByText(/Enter an amount from 0 to 1000000000/)).toBeInTheDocument();
  });

  it("blocks the submit while the member TPM is out of range", async () => {
    const onSubmit = renderNumericForm();

    fireEvent.change(screen.getByLabelText("Team Member TPM Limit"), { target: { value: "2000000000" } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "test@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Add Member" }));

    expect(await screen.findByText(/Enter a whole number from 0 to 1000000000/)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
