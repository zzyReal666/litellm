import { ChevronRight } from "lucide-react";
import i18n from "@/lib/i18n";
import React, { useEffect } from "react";
import { z } from "zod";
import { boundedAmountField } from "@/lib/forms/rateLimitField";
import { useZodForm } from "@/lib/forms/useZodForm";
import { useTranslation } from "react-i18next";
import { useUpdateBudget } from "@/app/(dashboard)/hooks/budgets/useBudgets";
import { budgetItem } from "@/app/(dashboard)/hooks/budgets/useBudgets";
import { applyBudgetPrecision } from "./budgetPrecision";
import { toast } from "@/lib/toast";
import { FieldGroup } from "@/components/ui/field";
import { FormField } from "@/components/shared/form/FormField";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type EditBudgetFormValues = Pick<
  budgetItem,
  "budget_id" | "tpm_limit" | "rpm_limit" | "tpd_limit" | "max_budget" | "budget_duration"
>;

const toFormValues = (budget: budgetItem): EditBudgetFormValues => ({
  budget_id: budget.budget_id,
  tpm_limit: budget.tpm_limit,
  rpm_limit: budget.rpm_limit,
  tpd_limit: budget.tpd_limit,
  max_budget: budget.max_budget,
  budget_duration: budget.budget_duration,
});

const BUDGET_DURATION_OPTIONS = [
  { value: "24h", labelKey: "budgets.editBudgetModal.daily", label: "daily" },
  { value: "7d", labelKey: "budgets.editBudgetModal.weekly", label: "weekly" },
  { value: "30d", labelKey: "budgets.editBudgetModal.monthly", label: "monthly" },
] as const;

interface EditBudgetModalProps {
  isModalVisible: boolean;
  setIsModalVisible: React.Dispatch<React.SetStateAction<boolean>>;
  existingBudget: budgetItem;
}
const EditBudgetModal: React.FC<EditBudgetModalProps> = ({ isModalVisible, setIsModalVisible, existingBudget }) => {
  const { t } = useTranslation();
  const [optionalSettingsOpen, setOptionalSettingsOpen] = React.useState(false);
  const editBudgetSchema = z.object({
    budget_id: z.string(),
    tpm_limit: boundedAmountField(i18n),
    rpm_limit: boundedAmountField(i18n),
    tpd_limit: boundedAmountField(i18n),
    max_budget: z.number().nullish(),
    budget_duration: z.string().nullish(),
  });
  const form = useZodForm(editBudgetSchema, { defaultValues: toFormValues(existingBudget) });
  const updateBudget = useUpdateBudget();

  useEffect(() => {
    form.reset(toFormValues(existingBudget));
  }, [existingBudget, form]);

  const handleCancel = () => {
    setIsModalVisible(false);
    form.reset();
  };

  const handleUpdate = async (formValues: EditBudgetFormValues) => {
    try {
      await updateBudget.mutateAsync(
        applyBudgetPrecision(
          optionalSettingsOpen ? formValues : { ...formValues, max_budget: undefined, budget_duration: undefined },
        ),
      );
      toast.success(t("budgets.editBudgetModal.budgetUpdated", { defaultValue: "Budget Updated" }));
      form.reset();
      setIsModalVisible(false);
    } catch (error) {
      console.error("Error updating the budget:", error);
      toast.fromError(
        t("budgets.editBudgetModal.errorUpdating", {
          error: String(error),
          defaultValue: "Error updating the budget: {{error}}",
        }),
      );
    }
  };

  return (
    <Dialog open={isModalVisible} onOpenChange={(open) => !open && handleCancel()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-[800px]">
        <DialogHeader>
          <DialogTitle>{t("budgets.editBudgetModal.title", { defaultValue: "Edit Budget" })}</DialogTitle>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(handleUpdate)} noValidate>
          <FieldGroup>
            <FormField
              control={form.control}
              name="budget_id"
              label={t("budgets.editBudgetModal.budgetIdLabel", { defaultValue: "Budget ID" })}
              description={t("budgets.editBudgetModal.budgetIdHelp", {
                defaultValue: "Budget ID cannot be changed after creation",
              })}
            >
              {({ ref, ...field }) => <Input {...field} ref={ref} value={field.value ?? ""} disabled />}
            </FormField>
            <FormField
              control={form.control}
              name="tpm_limit"
              label={t("budgets.editBudgetModal.tpmLimitLabel", { defaultValue: "Max Tokens per minute" })}
              description={t("budgetsPage.budgetModal.tpmLimitHelp", {
                defaultValue: "Leave blank for no 中安云科 AI 安全网关 limit. Provider rate limits still apply.",
              })}
            >
              {({ ref, value, onChange, ...field }) => (
                <Input
                  {...field}
                  ref={ref}
                  type="number"
                  step={1}
                  value={value ?? ""}
                  onChange={(event) => onChange(event.target.value === "" ? null : event.target.valueAsNumber)}
                />
              )}
            </FormField>
            <FormField
              control={form.control}
              name="rpm_limit"
              label={t("budgets.editBudgetModal.rpmLimitLabel", { defaultValue: "Max Requests per minute" })}
              description={t("budgetsPage.budgetModal.tpmLimitHelp", {
                defaultValue: "Leave blank for no 中安云科 AI 安全网关 limit. Provider rate limits still apply.",
              })}
            >
              {({ ref, value, onChange, ...field }) => (
                <Input
                  {...field}
                  ref={ref}
                  type="number"
                  step={1}
                  value={value ?? ""}
                  onChange={(event) => onChange(event.target.value === "" ? null : event.target.valueAsNumber)}
                />
              )}
            </FormField>
            <FormField
              control={form.control}
              name="tpd_limit"
              label={i18n.t("editBudgetModal.max-tokens-per-day-batch", { defaultValue: "Max Tokens per day (batch)" })}
              description={i18n.t("editBudgetModal.daily-token-budget-for-batch-submissions-whe", { defaultValue: "Daily token budget for batch submissions. When set, batches are charged against this instead of TPM/RPM." })}
            >
              {({ ref, value, onChange, ...field }) => (
                <Input
                  {...field}
                  ref={ref}
                  type="number"
                  step={1}
                  value={value ?? ""}
                  onChange={(event) => onChange(event.target.value === "" ? null : event.target.valueAsNumber)}
                />
              )}
            </FormField>

            <Collapsible open={optionalSettingsOpen} onOpenChange={setOptionalSettingsOpen} className="mt-20 mb-8">
              <CollapsibleTrigger className="group flex w-full items-center justify-between py-2 text-left">
                <b>{t("budgets.editBudgetModal.optionalSettings", { defaultValue: "Optional Settings" })}</b>
                <ChevronRight className="size-4 text-muted-foreground transition-transform group-data-panel-open:rotate-90" />
              </CollapsibleTrigger>
              <CollapsibleContent>
                <FormField
                  control={form.control}
                  name="max_budget"
                  label={t("budgets.editBudgetModal.maxBudgetLabel", { defaultValue: "Max Budget (CNY)" })}
                >
                  {({ ref, value, onChange, ...field }) => (
                    <Input
                      {...field}
                      ref={ref}
                      type="number"
                      step={0.01}
                      value={value ?? ""}
                      onChange={(event) => onChange(event.target.value === "" ? null : event.target.valueAsNumber)}
                    />
                  )}
                </FormField>
                <FormField
                  className="mt-8"
                  control={form.control}
                  name="budget_duration"
                  label={t("budgets.editBudgetModal.resetBudgetLabel", { defaultValue: "Reset Budget" })}
                >
                  {({ id, value, onChange, "aria-invalid": ariaInvalid, "aria-describedby": ariaDescribedBy }) => (
                    <Select
                      items={BUDGET_DURATION_OPTIONS.map((option) => ({
                        value: option.value,
                        label: t(option.labelKey, { defaultValue: option.label }),
                      }))}
                      value={value ?? null}
                      onValueChange={onChange}
                    >
                      <SelectTrigger id={id} aria-invalid={ariaInvalid} aria-describedby={ariaDescribedBy}>
                        <SelectValue
                          placeholder={t("commonComponents.rateLimitCell.notAvailable", { defaultValue: "n/a" })}
                        />
                      </SelectTrigger>
                      <SelectContent>
                        {BUDGET_DURATION_OPTIONS.map((option) => (
                          <SelectItem key={option.value} value={option.value}>
                            {t(option.labelKey, { defaultValue: option.label })}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </FormField>
              </CollapsibleContent>
            </Collapsible>
          </FieldGroup>

          <div style={{ textAlign: "right", marginTop: "10px" }}>
            <Button type="submit">{t("common.save", { defaultValue: "Save" })}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default EditBudgetModal;
