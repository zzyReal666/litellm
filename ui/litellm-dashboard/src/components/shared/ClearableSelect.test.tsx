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

    expect(screen.queryByRole("option", { name: /^none$/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /clear/i }));
    expect(onValueChange).toHaveBeenCalledWith(null);
  });

  it("hides the clear button when nothing is selected", () => {
    render(<ClearableSelect items={items} value={null} onValueChange={vi.fn()} aria-label="Pick" />);

    expect(screen.queryByRole("button", { name: /clear/i })).not.toBeInTheDocument();
  });
});
