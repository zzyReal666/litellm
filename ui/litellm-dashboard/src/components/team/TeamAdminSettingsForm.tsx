"use client";

import { Save } from "lucide-react";
import type { ChangeEvent } from "react";
import i18n from "@/lib/i18n";
import {
  boundedAmountField,
  boundedLimitInputField,
  MAX_AMOUNT_DECIMALS,
  MAX_LIMIT_DIGITS,
  RPM_BOUNDS,
  RPM_LIMIT_DIGITS,
  TPM_BOUNDS,
  TPM_LIMIT_DIGITS,
} from "@/lib/forms/rateLimitField";
import { useWatch } from "react-hook-form";
import { z } from "zod";

import { FormField } from "@/components/shared/form/FormField";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { UiLoadingSpinner } from "@/components/ui/ui-loading-spinner";
import { useZodForm } from "@/lib/forms/useZodForm";

import NumericalInput from "../shared/numerical_input";
import {
  TEAM_ADMIN_SETTINGS_FIELDS,
  teamAdminFieldLabel,
  teamAdminSettingsChanges,
  type TeamAdminSettingsChanges,
  type TeamAdminSettingsField,
  type TeamAdminSettingsValues,
} from "./teamAdminEditAccess";

const teamAdminSettingsSchema = z.object({
  tpm_limit: boundedLimitInputField(i18n, TPM_BOUNDS),
  rpm_limit: boundedLimitInputField(i18n, RPM_BOUNDS),
  max_budget: boundedAmountField(i18n),
});

const INPUT_STEP: Readonly<Record<TeamAdminSettingsField, number>> = { tpm_limit: 1, rpm_limit: 1, max_budget: 0.01 };

const INPUT_MAX_LENGTH: Readonly<Record<TeamAdminSettingsField, number | undefined>> = {
  tpm_limit: TPM_LIMIT_DIGITS,
  rpm_limit: RPM_LIMIT_DIGITS,
  max_budget: MAX_LIMIT_DIGITS,
};

interface TeamAdminSettingsFormProps {
  initialValues: TeamAdminSettingsValues;
  editableFields: ReadonlySet<string>;
  isSaving: boolean;
  onCancel: () => void;
  onSave: (changes: TeamAdminSettingsChanges) => Promise<void>;
}

export default function TeamAdminSettingsForm({
  initialValues,
  editableFields,
  isSaving,
  onCancel,
  onSave,
}: TeamAdminSettingsFormProps) {
  const form = useZodForm(teamAdminSettingsSchema, { defaultValues: initialValues });
  const draft = useWatch({ control: form.control });
  const hasChanges = Object.keys(teamAdminSettingsChanges(draft, initialValues, editableFields)).length > 0;
  const submit = form.handleSubmit((values) => onSave(teamAdminSettingsChanges(values, initialValues, editableFields)));

  const revalidateField = (name: TeamAdminSettingsField) => {
    window.setTimeout(() => {
      void form.trigger(name);
    }, 0);
  };

  return (
    <form onSubmit={(event) => void submit(event)}>
      <FieldGroup>
        <p className="text-sm text-muted-foreground">
          {i18n.t("teamAdminSettingsForm.a-proxy-admin-chose-which-settings-team-admi", {
            defaultValue:
              "A proxy admin chose which settings team admins can change. Ask a proxy admin to change anything else.",
          })}
        </p>
        {TEAM_ADMIN_SETTINGS_FIELDS.filter((name) => editableFields.has(name)).map((name) => (
          <FormField key={name} control={form.control} name={name} label={teamAdminFieldLabel(name)}>
            {({ ref, value, onChange, ...field }) => (
              <NumericalInput
                {...field}
                ref={ref}
                value={value ?? ""}
                step={INPUT_STEP[name]}
                maxLength={INPUT_MAX_LENGTH[name]}
                maxDecimals={name === "max_budget" ? MAX_AMOUNT_DECIMALS : undefined}
                onChange={(event: ChangeEvent<HTMLInputElement>) => {
                  onChange(event);
                  revalidateField(name);
                }}
              />
            )}
          </FormField>
        ))}
      </FieldGroup>

      <div className="mt-6 flex items-center justify-end gap-2">
        <Button type="button" variant="outline" onClick={onCancel} disabled={isSaving}>
          Cancel
        </Button>
        <Button type="submit" disabled={isSaving || !hasChanges}>
          {isSaving ? <UiLoadingSpinner className="size-4" /> : <Save className="size-4" />}
          {i18n.t("teamAdminSettingsForm.save-changes", { defaultValue: "Save Changes" })}
        </Button>
      </div>
    </form>
  );
}
