import i18n from "@/lib/i18n";
import type { ChangeEvent } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { isValidBoundedLimitValue, RPM_BOUNDS, RPM_LIMIT_DIGITS } from "@/lib/forms/rateLimitField";
import NumericalInput from "../shared/numerical_input";

export interface TagRateLimitEntry {
  // Stable identity for React list keys so deleting a middle row doesn't shift
  // the controlled inputs of the rows below it.
  id: string;
  tag: string;
  rpm_limit: number | null;
}

let nextRowId = 0;
const newRowId = (): string => `tag-row-${nextRowId++}`;

export interface TagRateLimits {
  tag_rpm_limit: Record<string, number>;
}

const isNamedRow = (row: TagRateLimitEntry): boolean => row.tag.trim() !== "";

export const isTagRpmLimitValid = (row: TagRateLimitEntry): boolean =>
  row.rpm_limit === null || isValidBoundedLimitValue(row.rpm_limit, RPM_BOUNDS);

export const invalidTagRateLimitRow = (rows: readonly TagRateLimitEntry[]): TagRateLimitEntry | undefined =>
  rows.find((row) => isNamedRow(row) && !isTagRpmLimitValid(row));

type Translate = (key: string, options: { readonly defaultValue: string; readonly max: number }) => string;

export const tagRpmLimitRangeMessage = (
  translate: Translate = (key, options) => i18n.t(key, { defaultValue: options.defaultValue, max: options.max }),
): string =>
  translate(RPM_BOUNDS.messageKey, {
    defaultValue: RPM_BOUNDS.defaultMessage,
    max: RPM_BOUNDS.max,
  });

// Build the rpm limit map from editor rows. A tag only enters the map when its
// name is non-empty and the RPM cell holds a number.
export const tagRowsToLimits = (rows: TagRateLimitEntry[]): TagRateLimits => {
  const tag_rpm_limit: Record<string, number> = {};
  rows.forEach(({ tag, rpm_limit }) => {
    const name = tag.trim();
    if (!name) return;
    if (typeof rpm_limit === "number") tag_rpm_limit[name] = rpm_limit;
  });
  return { tag_rpm_limit };
};

// Coerce an untyped metadata value into a {tag: number} map, dropping anything
// that isn't a numeric entry. Key metadata is loosely typed, so validate here.
const toNumberMap = (raw: unknown): Record<string, number> => {
  if (!raw || typeof raw !== "object") return {};
  const out: Record<string, number> = {};
  Object.entries(raw as Record<string, unknown>).forEach(([tag, limit]) => {
    if (typeof limit === "number") out[tag] = limit;
  });
  return out;
};

// Reconstruct editor rows from the stored rpm map.
export const tagLimitsToRows = (tagRpmLimit?: unknown): TagRateLimitEntry[] => {
  const rpm = toNumberMap(tagRpmLimit);
  return Object.keys(rpm).map((tag) => ({
    id: newRowId(),
    tag,
    rpm_limit: rpm[tag],
  }));
};

interface TagRateLimitEditorProps {
  value: TagRateLimitEntry[];
  onChange: (v: TagRateLimitEntry[]) => void;
}

export function TagRateLimitEditor({ value, onChange }: TagRateLimitEditorProps) {
  const { t } = useTranslation();
  const addRow = () => {
    onChange([...value, { id: newRowId(), tag: "", rpm_limit: null }]);
  };

  const removeRow = (idx: number) => {
    onChange(value.filter((_, i) => i !== idx));
  };

  const updateRow = (idx: number, field: keyof TagRateLimitEntry, fieldValue: string | number | null) => {
    onChange(value.map((row, i) => (i === idx ? { ...row, [field]: fieldValue } : row)));
  };

  return (
    <div>
      {value.map((row, idx) => (
        <div key={row.id} style={{ marginBottom: 12 }}>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <Input
              aria-label={t("usagePage.entityUsage.entityTag", { defaultValue: "Tag" })}
              value={row.tag}
              onChange={(e) => updateRow(idx, "tag", e.target.value)}
              placeholder={t("keyTeamHelpers.tagRateLimit.tagLabel", { defaultValue: "Tag (e.g. cell-1)" })}
              style={{ width: 180 }}
            />
            <NumericalInput
              aria-label={t("keyTeamHelpers.tagRateLimit.rpmLimitAriaLabel", { defaultValue: "RPM limit" })}
              aria-invalid={isNamedRow(row) && !isTagRpmLimitValid(row) ? "true" : undefined}
              step={1}
              min={0}
              maxLength={RPM_LIMIT_DIGITS}
              value={row.rpm_limit ?? ""}
              onChange={(e: ChangeEvent<HTMLInputElement>) =>
                updateRow(idx, "rpm_limit", e.target.value === "" ? null : Number(e.target.value))
              }
              placeholder={t("organizations.rpmLabel", { defaultValue: "RPM" })}
              style={{ width: 120 }}
            />
            <Button
              variant="destructive"
              size="sm"
              aria-label={t("keyTeamHelpers.tagRateLimit.removeAriaLabel", { defaultValue: "Remove tag limit" })}
              onClick={() => removeRow(idx)}
            >
              ✕
            </Button>
          </div>
          {isNamedRow(row) && !isTagRpmLimitValid(row) && (
            <p role="alert" className="mt-1 text-sm text-destructive">
              {tagRpmLimitRangeMessage(t)}
            </p>
          )}
        </div>
      ))}
      <Button
        variant="outline"
        size="sm"
        onClick={(e) => {
          e.preventDefault();
          addRow();
        }}
      >
        {i18n.t("tagRateLimitEditor.add-tag-limit", { defaultValue: "+ Add Tag Limit" })}
      </Button>
    </div>
  );
}
