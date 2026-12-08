import { Button } from "@/components/ui/button";
import i18n from "@/lib/i18n";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { clampAmountText, isValidAmountValue, MAX_AMOUNT } from "@/lib/forms/rateLimitField";
import React, { useState } from "react";
import { useTranslation } from "react-i18next";

export interface BudgetWindowEntry {
  budget_duration: string;
  max_budget: number | null;
}

export const isBudgetWindowAmountInvalid = (window: BudgetWindowEntry): boolean =>
  window.max_budget !== null && !isValidAmountValue(window.max_budget);

export const hasInvalidBudgetWindow = (windows: readonly BudgetWindowEntry[]): boolean =>
  windows.some(isBudgetWindowAmountInvalid);

type Translate = (key: string, options: { readonly defaultValue: string; readonly max: number }) => string;

export const budgetWindowAmountRangeMessage = (translate: Translate): string =>
  translate("validation.amountRange", {
    defaultValue: "Enter an amount from 0 to 1000000000 with at most six decimals, or leave empty for unlimited",
    max: MAX_AMOUNT,
  });

export const BUDGET_WINDOW_OPTIONS = [
  {
    value: "1h",
    label: "Hourly",
    labelKey: "keyTeamHelpers.budgetWindowsEditor.hourly",
    resetHint: "Resets every hour",
    resetHintKey: "keyTeamHelpers.budgetWindowsEditor.resetsEveryHour",
  },
  {
    value: "24h",
    label: "Daily",
    labelKey: "commonComponents.durationSelect.daily",
    resetHint: "Resets daily at midnight UTC",
    resetHintKey: "keyTeamHelpers.budgetWindowsEditor.resetsDailyMidnight",
  },
  {
    value: "7d",
    label: "Weekly",
    labelKey: "commonComponents.durationSelect.weekly",
    resetHint: "Resets every Sunday at midnight UTC",
    resetHintKey: "keyTeamHelpers.budgetWindowsEditor.resetsWeeklySunday",
  },
  {
    value: "30d",
    label: "Monthly",
    labelKey: "commonComponents.durationSelect.monthly",
    resetHint: "Resets on the 1st of every month at midnight UTC",
    resetHintKey: "keyTeamHelpers.budgetWindowsEditor.resetsMonthly",
  },
];

interface BudgetWindowsEditorProps {
  value: BudgetWindowEntry[];
  onChange: (v: BudgetWindowEntry[]) => void;
}

export function BudgetWindowsEditor({ value, onChange }: BudgetWindowsEditorProps) {
  const { t } = useTranslation();
  const [invalidRows, setInvalidRows] = useState<ReadonlySet<number>>(() => new Set());

  const addWindow = () => {
    setInvalidRows(new Set());
    onChange([...value, { budget_duration: "24h", max_budget: null }]);
  };

  const removeWindow = (idx: number) => {
    setInvalidRows(new Set());
    onChange(value.filter((_, i) => i !== idx));
  };

  const updateWindow = (idx: number, field: keyof BudgetWindowEntry, fieldValue: string | number | null) => {
    const updated = value.map((w, i) => (i === idx ? { ...w, [field]: fieldValue } : w));
    onChange(updated);
  };

  const updateWindowAmount = (idx: number, rawText: string) => {
    const text = clampAmountText(rawText);
    const valid = text === "" || isValidAmountValue(text);
    setInvalidRows((current) => {
      const next = new Set(current);
      if (valid) {
        next.delete(idx);
      } else {
        next.add(idx);
      }
      return next;
    });
    updateWindow(idx, "max_budget", text === "" ? null : Number(text));
    return text;
  };

  return (
    <div>
      {value.map((window, idx) => {
        const option = BUDGET_WINDOW_OPTIONS.find((o) => o.value === window.budget_duration);
        const hint = option ? t(option.resetHintKey, { defaultValue: option.resetHint }) : undefined;
        return (
          <div key={idx} style={{ marginBottom: 12 }}>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <Select
                items={BUDGET_WINDOW_OPTIONS.map((option) => ({
                  value: option.value,
                  label: t(option.labelKey, { defaultValue: option.label }),
                }))}
                value={window.budget_duration}
                onValueChange={(v: string | null) => v && updateWindow(idx, "budget_duration", v)}
              >
                <SelectTrigger className="w-[130px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {BUDGET_WINDOW_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {t(option.labelKey, { defaultValue: option.label })}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <InputGroup className="w-40">
                <InputGroupAddon>
                  <InputGroupText>¥</InputGroupText>
                </InputGroupAddon>
                <InputGroupInput
                  type="number"
                  step={0.01}
                  min={0}
                  value={window.max_budget ?? ""}
                  onChange={(event) => {
                    const text = updateWindowAmount(idx, event.target.value);
                    if (text !== event.target.value) {
                      event.target.value = text;
                    }
                  }}
                  onBlur={(event) => {
                    const typed = event.target.valueAsNumber;
                    if (!Number.isNaN(typed)) {
                      updateWindow(idx, "max_budget", Number(typed.toFixed(2)));
                    }
                  }}
                  placeholder={t("keyTeamHelpers.budgetWindowsEditor.maxSpendPlaceholder", {
                    defaultValue: "Max spend (¥)",
                  })}
                />
              </InputGroup>
              <Button
                variant="ghost"
                size="sm"
                className="px-1 text-destructive hover:text-destructive/80"
                onClick={() => removeWindow(idx)}
              >
                ✕
              </Button>
            </div>
            {hint && <div style={{ fontSize: 11, color: "#888", marginTop: 3, marginLeft: 2 }}>↻ {hint}</div>}
            {invalidRows.has(idx) && (
              <p role="alert" className="mt-1 text-xs text-destructive">
                {budgetWindowAmountRangeMessage(t)}
              </p>
            )}
          </div>
        );
      })}
      <Button
        variant="outline"
        size="sm"
        onClick={(e) => {
          e.preventDefault();
          addWindow();
        }}
      >
        {i18n.t("budgetWindowsEditor.add-budget-window", { defaultValue: "+ Add Budget Window" })}
      </Button>
    </div>
  );
}
