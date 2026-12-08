import React, { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  BudgetWindowEntry,
  BudgetWindowsEditor,
  budgetWindowAmountRangeMessage,
  hasInvalidBudgetWindow,
} from "./BudgetWindowsEditor";

function Harness({ initial = [] as BudgetWindowEntry[] }: { initial?: BudgetWindowEntry[] }) {
  const [windows, setWindows] = useState<BudgetWindowEntry[]>(initial);
  return <BudgetWindowsEditor value={windows} onChange={setWindows} />;
}

const windowWith = (maxBudget: number | null): BudgetWindowEntry[] => [
  { budget_duration: "30d", max_budget: maxBudget },
];

describe("BudgetWindowsEditor", () => {
  it("accepts an amount at the amount maximum without an error", () => {
    render(<Harness initial={windowWith(null)} />);
    const amount = screen.getByPlaceholderText("Max spend (¥)");

    fireEvent.change(amount, { target: { value: "1000000000" } });

    expect(amount).toHaveValue(1000000000);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("flags an amount above the maximum and keeps the typed value visible", () => {
    render(<Harness initial={windowWith(null)} />);
    const amount = screen.getByPlaceholderText("Max spend (¥)");

    fireEvent.change(amount, { target: { value: "1000000001" } });

    expect(amount).toHaveValue(1000000001);
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });

  it("trims integer digits to ten and decimals to six as it is typed", () => {
    render(<Harness initial={windowWith(null)} />);
    const amount = screen.getByPlaceholderText("Max spend (¥)");

    fireEvent.change(amount, { target: { value: "10000000009" } });
    expect(amount).toHaveValue(1000000000);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    fireEvent.change(amount, { target: { value: "12.123456789" } });
    expect(amount).toHaveValue(12.123456);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("clears the error once the amount is corrected", () => {
    render(<Harness initial={windowWith(null)} />);
    const amount = screen.getByPlaceholderText("Max spend (¥)");

    fireEvent.change(amount, { target: { value: "1000000001" } });
    expect(screen.getByRole("alert")).toBeInTheDocument();

    fireEvent.change(amount, { target: { value: "100" } });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(amount).toHaveValue(100);
  });
});

describe("hasInvalidBudgetWindow", () => {
  it("rejects a cap above the amount maximum", () => {
    expect(hasInvalidBudgetWindow(windowWith(1_000_000_001))).toBe(true);
    expect(hasInvalidBudgetWindow(windowWith(-1))).toBe(true);
  });

  it("accepts a cap at the maximum or an unset cap", () => {
    expect(hasInvalidBudgetWindow(windowWith(1_000_000_000))).toBe(false);
    expect(hasInvalidBudgetWindow(windowWith(null))).toBe(false);
    expect(hasInvalidBudgetWindow([])).toBe(false);
  });
});

describe("budgetWindowAmountRangeMessage", () => {
  it("names the amount maximum", () => {
    expect(budgetWindowAmountRangeMessage((_key, options) => String(options.max))).toContain("1000000000");
  });
});
