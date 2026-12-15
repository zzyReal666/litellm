import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { ClearableSelect } from "./ClearableSelect";

const items = [
  { value: "a", label: "Option A" },
  { value: "b", label: "Option B" },
];

describe("ClearableSelect", () => {
  it("offers no None entry and clears the whole control through its clear button", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<ClearableSelect items={items} value="a" onValueChange={onValueChange} aria-label="Pick" />);

    await user.click(screen.getByRole("combobox", { name: "Pick" }));
    expect(await screen.findByRole("option", { name: "Option A" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /^none$/i })).not.toBeInTheDocument();

    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: /clear/i }));
    expect(onValueChange).toHaveBeenCalledWith(null);
  });

  it("shows the plain label on the trigger and the rich option label in the list", async () => {
    const user = userEvent.setup();
    render(
      <ClearableSelect
        items={[{ value: "a", label: "Option A", optionLabel: <span>Option A detailed</span> }]}
        value="a"
        onValueChange={vi.fn()}
        aria-label="Pick"
      />,
    );

    expect(screen.getByRole("combobox", { name: "Pick" })).toHaveTextContent("Option A");
    expect(screen.queryByText("Option A detailed")).not.toBeInTheDocument();

    await user.click(screen.getByRole("combobox", { name: "Pick" }));
    expect(await screen.findByText("Option A detailed")).toBeInTheDocument();
  });

  it("hides the clear button when nothing is selected", () => {
    render(<ClearableSelect items={items} value={null} onValueChange={vi.fn()} aria-label="Pick" />);

    expect(screen.queryByRole("button", { name: /clear/i })).not.toBeInTheDocument();
  });
});
