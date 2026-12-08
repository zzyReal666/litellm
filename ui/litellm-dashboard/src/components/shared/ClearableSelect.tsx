"use client";

import { X } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export interface ClearableSelectOption {
  readonly value: string;
  readonly label: ReactNode;
}

interface ClearableSelectProps {
  id?: string;
  items: readonly ClearableSelectOption[];
  value: string | null;
  onValueChange: (value: string | null) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  "aria-label"?: string;
  onBlur?: () => void;
}

export function ClearableSelect({
  id,
  items,
  value,
  onValueChange,
  placeholder,
  disabled = false,
  className,
  onBlur,
  "aria-label": ariaLabel,
}: ClearableSelectProps) {
  const { t } = useTranslation();
  const hasValue = value !== null && value !== "";

  return (
    <div className="relative">
      <Select
        items={items.map((item) => ({ value: item.value, label: item.label }))}
        value={value}
        onValueChange={(next: string | null) => onValueChange(next)}
        disabled={disabled}
      >
        <SelectTrigger
          id={id}
          className={`w-full ${hasValue ? "pr-14" : ""} ${className ?? ""}`}
          onBlur={onBlur}
          aria-label={ariaLabel}
        >
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {hasValue && !disabled && (
        <button
          type="button"
          aria-label={t("common.clear", { defaultValue: "Clear" })}
          data-testid="clearable-select-clear"
          className="absolute right-8 top-1/2 -translate-y-1/2 rounded-sm p-0.5 text-muted-foreground hover:text-foreground"
          onClick={() => onValueChange(null)}
        >
          <X className="size-4" />
        </button>
      )}
    </div>
  );
}

export default ClearableSelect;
