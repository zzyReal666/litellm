"use client";

import React from "react";
import i18n from "@/lib/i18n";

import { useBudgetOptions } from "@/app/(dashboard)/hooks/budgets/useBudgetOptions";
import type { budgetItem } from "@/app/(dashboard)/hooks/budgets/useBudgets";
import { SearchSelect, type SearchSelectOption } from "@/components/shared/SearchSelect";

export const END_USER_BUDGET_HINT =
  "Reusable budget applied to every new customer (end user) this key creates via `user` or x-litellm-end-user-id. " +
  "Overrides the proxy-wide max_end_user_budget_id; customers that already have their own budget keep it.";

interface EndUserBudgetSelectProps {
  readonly id?: string;
  readonly accessToken: string | null;
  readonly value: string | null;
  readonly onChange: (next: string | null) => void;
  readonly canEdit: boolean;
}

const budgetSublabel = (budget: budgetItem): string | undefined => {
  const parts = [
    budget.max_budget != null ? `¥${budget.max_budget}` : null,
    budget.budget_duration
      ? i18n.t("endUserBudgetSelect.resets-duration", {
          duration: budget.budget_duration,
          defaultValue: "resets {{duration}}",
        })
      : null,
  ].filter((part): part is string => part !== null);
  return parts.length > 0 ? parts.join(", ") : undefined;
};

export const EndUserBudgetSelect: React.FC<EndUserBudgetSelectProps> = ({
  id,
  accessToken,
  value,
  onChange,
  canEdit,
}) => {
  const { data: budgets } = useBudgetOptions(accessToken, canEdit);
  const options: SearchSelectOption[] = (budgets ?? []).map((budget) => ({
    label: budget.budget_id,
    value: budget.budget_id,
    sublabel: budgetSublabel(budget),
  }));

  return (
    <SearchSelect
      inputId={id}
      aria-label={i18n.t("endUserBudgetSelect.default-customer-budget", { defaultValue: "Default Customer Budget" })}
      placeholder={i18n.t("endUserBudgetSelect.no-default-budget", { defaultValue: "No default budget" })}
      emptyText={i18n.t("endUserBudgetSelect.empty-text", {
        defaultValue: "No budgets found. Create one under Budgets.",
      })}
      options={options}
      value={value}
      onValueChange={onChange}
      disabled={!canEdit}
    />
  );
};
