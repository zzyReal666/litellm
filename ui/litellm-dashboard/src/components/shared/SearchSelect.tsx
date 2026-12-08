"use client";

import React from "react";
import { useTranslation } from "react-i18next";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox";

export interface SearchSelectOption {
  label: string;
  value: string;
  /** Optional muted second line (e.g. an id); also matched when searching. */
  sublabel?: string;
  /** Optional leading glyph (e.g. a provider logo); not matched when searching. */
  icon?: React.ReactNode;
}

interface SearchSelectProps {
  options: SearchSelectOption[];
  value?: string | null;
  onValueChange: (value: string | null) => void;
  placeholder?: string;
  emptyText?: string;
  disabled?: boolean;
  className?: string;
  inputId?: string;
  allowClear?: boolean;
  onClear?: () => void;
  "aria-label"?: string;
}

const matchesQuery = (option: SearchSelectOption, query: string): boolean => {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return option.label.toLowerCase().includes(q) || (option.sublabel?.toLowerCase().includes(q) ?? false);
};

export function SearchSelect({
  options,
  value,
  onValueChange,
  placeholder,
  emptyText,
  disabled = false,
  className,
  inputId,
  allowClear = true,
  onClear,
  "aria-label": ariaLabel,
}: SearchSelectProps) {
  const { t } = useTranslation();
  const resolvedPlaceholder = placeholder ?? t("shared.searchSelect.selectPlaceholder", { defaultValue: "Select…" });
  const resolvedEmptyText = emptyText ?? t("shared.searchSelect.noResults", { defaultValue: "No results" });
  const selected =
    value == null || value === "" ? null : options.find((option) => option.value === value) ?? { label: value, value };
  const items =
    selected !== null && !options.some((option) => option.value === selected.value) ? [selected, ...options] : options;

  return (
    <Combobox
      items={items}
      value={selected}
      onValueChange={(item: SearchSelectOption | null) => onValueChange(item?.value ?? null)}
      isItemEqualToValue={(a: SearchSelectOption, b: SearchSelectOption) => a.value === b.value}
      itemToStringLabel={(item: SearchSelectOption) => item.label}
      filter={matchesQuery}
      disabled={disabled}
    >
      <ComboboxInput
        id={inputId}
        aria-label={ariaLabel}
        placeholder={resolvedPlaceholder}
        showClear={allowClear && value != null && value !== ""}
        clearAriaLabel={t("common.clear", { defaultValue: "Clear" })}
        onClear={onClear}
        className={`h-8 w-full text-sm ${className ?? ""}`}
      />
      <ComboboxContent side="bottom" collisionAvoidance={{ side: "shift", align: "shift", fallbackAxisSide: "none" }}>
        <ComboboxEmpty>{resolvedEmptyText}</ComboboxEmpty>
        <ComboboxList>
          {(item: SearchSelectOption) => (
            <ComboboxItem key={item.value} value={item}>
              {item.icon}
              <span className="flex min-w-0 flex-col">
                <span className="truncate">{item.label}</span>
                {item.sublabel != null && item.sublabel !== "" && (
                  <span className="truncate text-xs text-muted-foreground">{item.sublabel}</span>
                )}
              </span>
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
