import React, { useEffect, useMemo, useState } from "react";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { z } from "zod";
import {
  boundedLimitInputField,
  isValidAmountValue,
  isValidRateLimitValue,
  MAX_LIMIT_DIGITS,
} from "@/lib/forms/rateLimitField";
import NumericalInput from "../shared/numerical_input";
import BudgetDurationDropdown from "../common_components/budget_duration_dropdown";
import { FieldGroup } from "@/components/ui/field";
import { FormField } from "@/components/shared/form/FormField";
import { MultiSelect } from "@/components/shared/MultiSelect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { UtcDateTimeInput } from "@/components/shared/form/UtcDateTimeInput";
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { UiLoadingSpinner } from "@/components/ui/ui-loading-spinner";
import { useZodForm } from "@/lib/forms/useZodForm";
import {
  buildMemberFormData,
  buildMemberFormValues,
  emptyMemberFormValues,
  TEMP_BUDGET_PAIR_MESSAGE,
  tempBudgetPairError,
  type MemberAdditionalField,
  type MemberFieldsConfig,
  type MemberFormValues,
} from "./memberFormValues";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface BaseMember {
  user_email?: string;
  user_id?: string;
  role: string;
}

interface ModalConfig extends MemberFieldsConfig {
  title: string;
}

interface MemberModalProps<T extends BaseMember> {
  visible: boolean;
  onCancel: () => void;
  onSubmit: (data: T) => void;
  initialData?: T | null;
  mode: "add" | "edit";
  config: ModalConfig;
}

dayjs.extend(utc);

const isEmailish = (value: string): boolean => value === "" || z.email().safeParse(value).success;

const memberFieldSchema = z.union([z.string(), z.number(), z.null(), z.array(z.string())]).optional();

const numericFieldSchema = (field: MemberAdditionalField, t: TFunction) => {
  if (field.validation === undefined) return memberFieldSchema;
  if (field.bounds !== undefined) return boundedLimitInputField(t, field.bounds);
  const message =
    field.validation === "amount"
      ? t("validation.amountRange", {
          defaultValue: "Enter an amount from 0 to 1000000000 with at most six decimals, or leave empty for unlimited",
        })
      : t("validation.rateLimitWholeNumber", {
          defaultValue: "Enter a whole number from 0 to 1000000000, or leave empty for unlimited",
        });
  const isValid = field.validation === "amount" ? isValidAmountValue : isValidRateLimitValue;
  return z.union([z.string(), z.number()]).nullish().refine(isValid, { message });
};

const buildMemberSchema = (config: ModalConfig, t: TFunction): z.ZodType<MemberFormValues, MemberFormValues> => {
  const roleRequiredMessage = t("teamPage.editMembership.roleRequired", { defaultValue: "Please select a role!" });
  const shape = {
    user_email: z
      .string()
      .refine(isEmailish, t("teamPage.editMembership.emailInvalid", { defaultValue: "Please enter a valid email!" }))
      .nullish(),
    user_id: z.string().nullish(),
    role: z.string({ error: roleRequiredMessage }).min(1, roleRequiredMessage),
    ...Object.fromEntries((config.additionalFields ?? []).map((field) => [field.name, numericFieldSchema(field, t)])),
  };

  return z.object(shape).superRefine((values, ctx) => {
    const missingField = tempBudgetPairError(values);
    if (missingField !== null) {
      ctx.addIssue({
        code: "custom",
        path: [missingField],
        message: t("teamPage.editMembership.tempBudgetPairRequired", {
          defaultValue: TEMP_BUDGET_PAIR_MESSAGE,
        }),
      });
    }
  });
};

const MemberModal = <T extends BaseMember>({
  visible,
  onCancel,
  onSubmit,
  initialData,
  mode,
  config,
}: MemberModalProps<T>) => {
  const { t } = useTranslation();
  const schema = useMemo(() => buildMemberSchema(config, t), [config, t]);
  const form = useZodForm(schema, { defaultValues: emptyMemberFormValues(config) });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const revalidateField = (name: string) => {
    window.setTimeout(() => {
      void form.trigger(name);
    }, 0);
  };

  useEffect(() => {
    if (visible) {
      form.reset(buildMemberFormValues(mode, initialData as MemberFormValues | null | undefined, config));
    }
  }, [visible, initialData, mode, form, config]);

  const handleSubmit = async (values: MemberFormValues) => {
    try {
      setIsSubmitting(true);
      await Promise.resolve(onSubmit(buildMemberFormData(values) as unknown as T));
      form.reset(emptyMemberFormValues(config));
    } catch (error) {
      console.error("Form submission error:", error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const getRoleLabel = (value: string) => config.roleOptions.find((option) => option.value === value)?.label || value;

  const orderedRoleOptions =
    mode === "edit" && initialData
      ? [
          ...config.roleOptions.filter((option) => option.value === initialData.role),
          ...config.roleOptions.filter((option) => option.value !== initialData.role),
        ]
      : config.roleOptions;

  const renderField = (field: MemberAdditionalField, name: string) => (
    <FormField key={name} control={form.control} name={name} label={field.label}>
      {({ ref, id, value, onChange, ...rest }) => {
        switch (field.type) {
          case "input":
            return (
              <Input
                {...rest}
                id={id}
                ref={ref}
                placeholder={field.placeholder}
                value={typeof value === "string" ? value : ""}
                onChange={(event) => onChange(event.target.value)}
              />
            );
          case "numerical":
            return (
              <NumericalInput
                {...rest}
                id={id}
                step={field.step || 1}
                min={field.min || 0}
                maxLength={field.validation === "rateLimit" ? field.bounds?.maxDigits ?? MAX_LIMIT_DIGITS : undefined}
                style={{ width: "100%" }}
                placeholder={
                  field.placeholder ||
                  t("teamPage.editMembership.numericalPlaceholder", { defaultValue: "Enter a numerical value" })
                }
                value={value ?? ""}
                onChange={(event: React.ChangeEvent<HTMLInputElement>) => {
                  onChange(event.target.value);
                  revalidateField(name);
                }}
              />
            );
          case "select":
            return (
              <Select
                items={Object.fromEntries((field.options ?? []).map((option) => [option.value, option.label]))}
                value={typeof value === "string" && value !== "" ? value : null}
                onValueChange={(selected: string | null) => onChange(selected ?? undefined)}
              >
                <SelectTrigger id={id} className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {field.options?.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            );
          case "multi-select":
            return (
              <MultiSelect
                options={field.options ?? []}
                value={Array.isArray(value) ? value : []}
                onValueChange={onChange}
                placeholder={
                  field.placeholder ||
                  t("teamPage.editMembership.selectOptionsPlaceholder", { defaultValue: "Select options" })
                }
              />
            );
          case "budget-duration":
            return (
              <BudgetDurationDropdown
                id={id}
                value={typeof value === "string" ? value : null}
                onChange={(next) => onChange(mode === "add" ? next ?? undefined : next)}
              />
            );
          case "utc-datetime":
            return (
              <UtcDateTimeInput
                {...rest}
                id={id}
                ref={ref}
                value={typeof value === "string" && value !== "" ? dayjs.utc(value) : null}
                onChange={(next) => onChange(next !== null ? next.toISOString() : null)}
              />
            );
          default:
            return null;
        }
      }}
    </FormField>
  );

  return (
    <Dialog open={visible} onOpenChange={(open) => !open && onCancel()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-[1000px]">
        <DialogHeader>
          <DialogTitle>
            {config.title ||
              (mode === "add"
                ? t("teamPage.editMembership.addMemberTitle", { defaultValue: "Add Member" })
                : t("teamPage.editMembership.editMemberTitle", { defaultValue: "Edit Member" }))}
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(handleSubmit)}>
          <FieldGroup>
            {config.showEmail && (
              <FormField
                control={form.control}
                name="user_email"
                label={t("teamPage.editMembership.emailLabel", { defaultValue: "Email" })}
              >
                {({ ref, value, onChange, ...rest }) => (
                  <Input
                    {...rest}
                    ref={ref}
                    placeholder={t("teamPage.editMembership.emailPlaceholder", { defaultValue: "user@example.com" })}
                    value={typeof value === "string" ? value : ""}
                    onChange={(event) => onChange(event.target.value)}
                  />
                )}
              </FormField>
            )}

            {config.showEmail && config.showUserId && (
              <div className="text-center text-sm text-muted-foreground">
                {t("teamPage.editMembership.orDivider", { defaultValue: "OR" })}
              </div>
            )}

            {config.showUserId && (
              <FormField
                control={form.control}
                name="user_id"
                label={t("teamPage.editMembership.userIdLabel", { defaultValue: "User ID" })}
              >
                {({ ref, value, onChange, ...rest }) => (
                  <Input
                    {...rest}
                    ref={ref}
                    placeholder={t("teamPage.editMembership.userIdPlaceholder", { defaultValue: "user_123" })}
                    value={typeof value === "string" ? value : ""}
                    onChange={(event) => onChange(event.target.value)}
                  />
                )}
              </FormField>
            )}

            <FormField
              control={form.control}
              name="role"
              label={
                <span className="flex items-center gap-2">
                  <span>{t("teamPage.editMembership.roleLabel", { defaultValue: "Role" })}</span>
                  {mode === "edit" && initialData && (
                    <span className="text-sm text-muted-foreground">
                      {t("teamPage.editMembership.roleCurrent", {
                        role: getRoleLabel(initialData.role),
                        defaultValue: "(Current: {{role}})",
                      })}
                    </span>
                  )}
                </span>
              }
            >
              {({ id, value, onChange }) => (
                <Select
                  items={Object.fromEntries(orderedRoleOptions.map((option) => [option.value, option.label]))}
                  value={typeof value === "string" && value !== "" ? value : null}
                  onValueChange={(selected: string | null) => onChange(selected ?? undefined)}
                >
                  <SelectTrigger id={id} className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {orderedRoleOptions.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </FormField>

            {config.additionalFields?.map((field) => renderField(field, field.name))}
          </FieldGroup>

          <div className="mt-6 text-right">
            <Button type="button" variant="outline" onClick={onCancel} disabled={isSubmitting} className="mr-2">
              {t("common.cancel", { defaultValue: "Cancel" })}
            </Button>
            <Button type="submit" variant="outline" disabled={isSubmitting}>
              {isSubmitting && <UiLoadingSpinner className="size-4" />}
              {mode === "add"
                ? isSubmitting
                  ? t("teamPage.editMembership.addingButton", { defaultValue: "Adding..." })
                  : t("teamPage.editMembership.addMemberButton", { defaultValue: "Add Member" })
                : isSubmitting
                  ? t("teamPage.editMembership.savingButton", { defaultValue: "Saving..." })
                  : t("teamPage.editMembership.saveChangesButton", { defaultValue: "Save Changes" })}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default MemberModal;
