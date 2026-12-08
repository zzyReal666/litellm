import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import i18n from "@/lib/i18n";
import React, { useMemo, useState } from "react";
import { z } from "zod";
import { all_admin_roles } from "@/utils/roles";
import BudgetDurationDropdown from "@/components/common_components/budget_duration_dropdown";
import { ModelMaxBudget, ModelMaxBudgetField } from "@/components/key_team_helpers/ModelMaxBudgetEditor";
import { modelMaxBudgetUpdate } from "@/components/key_team_helpers/modelMaxBudgetPayload";
import { useSeededState } from "@/components/key_team_helpers/useSeededState";
import { getModelDisplayName } from "@/components/key_team_helpers/fetch_available_models_team_key";
import MCPServerSelector from "@/components/mcp_server_management/MCPServerSelector";
import MCPToolPermissions from "@/components/mcp_server_management/MCPToolPermissions";
import type { ObjectPermission } from "@/components/object_permission_types";
import { MultiSelect } from "@/components/shared/MultiSelect";
import { FieldGroup } from "@/components/ui/field";
import { FormField } from "@/components/shared/form/FormField";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useZodForm } from "@/lib/forms/useZodForm";
import {
  boundedAmountInputField,
  boundedLimitInputField,
  clampAmountText,
  clampBoundedLimitText,
  MAX_ALIAS_LENGTH,
  MAX_LIMIT_DIGITS,
  RPM_BOUNDS,
  RPM_LIMIT_DIGITS,
  TPM_BOUNDS,
  TPM_LIMIT_DIGITS,
} from "@/lib/forms/rateLimitField";
import { roleDescription, roleLabel } from "@/utils/roleLabels";
import { CircleHelp } from "lucide-react";

const isBlank = (value: string | number | null | undefined): boolean =>
  value === null || value === undefined || String(value).trim() === "";

const toNullableNumber = (value: string | number | null | undefined): number | null | undefined => {
  if (value === undefined) {
    return undefined;
  }
  return isBlank(value) ? null : Number(value);
};

interface UserEditViewProps {
  userData: any;
  onCancel: () => void;
  onSubmit: (values: any) => void;
  teams: any[] | null;
  accessToken: string | null;
  userID: string | null;
  userRole: string | null;
  userModels: string[];
  possibleUIRoles: Record<string, Record<string, string>> | null;
  isBulkEdit?: boolean;
  objectPermission?: ObjectPermission | null;
  premiumUser?: boolean;
}

const MCP_SELECTION_SHAPE = z.object({
  servers: z.array(z.string()),
  accessGroups: z.array(z.string()),
  toolsets: z.array(z.string()),
});

// The proxy stores unset user fields as null rather than leaving them out, and
// antd forwarded whatever it was handed, so nullish is what keeps a loaded user
// editable at all.
const metadataValidationMessage = (): string =>
  i18n.t("userEditView.metadataInvalidJson", { defaultValue: "Metadata must be valid JSON" });

const isValidJsonObject = (raw: string | null | undefined): boolean => {
  if (!raw || raw.trim() === "") {
    return true;
  }
  try {
    const parsed = JSON.parse(raw);
    return parsed !== null && typeof parsed === "object";
  } catch {
    return false;
  }
};

const MAX_EMAIL_LENGTH = 254;

const userEditShape = {
  user_id: z.string().nullish(),
  user_email: z
    .string()
    .max(
      MAX_EMAIL_LENGTH,
      i18n.t("userEditView.emailTooLong", {
        defaultValue: "Email must be {{max}} characters or fewer",
        max: MAX_EMAIL_LENGTH,
      }),
    )
    .nullish(),
  user_alias: z
    .string()
    .max(
      MAX_ALIAS_LENGTH,
      i18n.t("userEditView.aliasTooLong", {
        defaultValue: "User alias must be {{max}} characters or fewer",
        max: MAX_ALIAS_LENGTH,
      }),
    )
    .nullish(),
  user_role: z.string().nullish(),
  models: z.array(z.string()),
  budget_duration: z.string().nullish(),
  metadata: z.string().nullish().refine(isValidJsonObject, { message: metadataValidationMessage() }),
  mcp_servers_and_groups: MCP_SELECTION_SHAPE.optional(),
  mcp_tool_permissions: z.record(z.string(), z.array(z.string())).optional(),
};

const userEditSchema = (unlimitedBudget: boolean, t: TFunction) =>
  z.object({
    ...userEditShape,
    tpm_limit: boundedLimitInputField(t, TPM_BOUNDS).transform(toNullableNumber),
    rpm_limit: boundedLimitInputField(t, RPM_BOUNDS).transform(toNullableNumber),
    max_budget: boundedAmountInputField(t).refine(
      (value) => unlimitedBudget || !isBlank(value),
      i18n.t("userEditView.budgetValidationMessage", {
        defaultValue: "Please enter a budget or select Unlimited Budget",
      }),
    ),
  });

type UserEditFormInput = z.input<ReturnType<typeof userEditSchema>>;
type UserEditFormValues = z.output<ReturnType<typeof userEditSchema>>;

const buildMcpFieldValues = (objectPermission: ObjectPermission | null | undefined) => ({
  mcp_servers_and_groups: {
    servers: objectPermission?.mcp_servers ?? [],
    accessGroups: objectPermission?.mcp_access_groups ?? [],
    toolsets: objectPermission?.mcp_toolsets ?? [],
  },
  mcp_tool_permissions: objectPermission?.mcp_tool_permissions ?? {},
});

// antd only reported the fields that were actually mounted, so the identity and
// MCP keys have to stay out of the store entirely when their controls are not
// rendered, or the request grows keys the previous form never sent.
const toFormValues = (
  userData: any,
  objectPermission: ObjectPermission | null | undefined,
  isBulkEdit: boolean,
  canEditMcpPermissions: boolean,
): UserEditFormInput => {
  const maxBudget = userData.user_info?.max_budget;
  const isUnlimited = maxBudget === null || maxBudget === undefined;
  return {
    ...(isBulkEdit
      ? {}
      : {
          user_id: userData.user_id,
          user_email: userData.user_info?.user_email,
          tpm_limit: userData.user_info?.tpm_limit ?? "",
          rpm_limit: userData.user_info?.rpm_limit ?? "",
        }),
    user_alias: userData.user_info?.user_alias,
    user_role: userData.user_info?.user_role,
    models: userData.user_info?.models || [],
    max_budget: isUnlimited ? "" : maxBudget,
    budget_duration: userData.user_info?.budget_duration,
    metadata: userData.user_info?.metadata ? JSON.stringify(userData.user_info.metadata, null, 2) : undefined,
    ...(canEditMcpPermissions ? buildMcpFieldValues(objectPermission) : {}),
  };
};

type ParsedMetadata = { ok: true; value: unknown } | { ok: false };

const parseMetadata = (metadata: string | null | undefined): ParsedMetadata => {
  if (!metadata) {
    return { ok: true, value: metadata };
  }
  try {
    return { ok: true, value: JSON.parse(metadata) };
  } catch (error) {
    console.error("Error parsing metadata JSON:", error);
    return { ok: false };
  }
};

const changedLimit = (
  value: number | null | undefined,
  stored: number | null | undefined,
): number | null | undefined => (value === (stored ?? null) ? undefined : value);

const labelWithHint = (label: string, hint: string): React.ReactNode => (
  <>
    {label}
    <Tooltip>
      <TooltipTrigger render={<CircleHelp className="size-3.5 shrink-0 cursor-help text-muted-foreground" />} />
      <TooltipContent>{hint}</TooltipContent>
    </Tooltip>
  </>
);

export function UserEditView({
  userData,
  onCancel,
  onSubmit,
  teams,
  accessToken,
  userID,
  userRole,
  userModels,
  possibleUIRoles,
  isBulkEdit = false,
  objectPermission,
  premiumUser = false,
}: UserEditViewProps) {
  const { t } = useTranslation();
  const canEditMcpPermissions = !isBulkEdit && all_admin_roles.includes(userRole || "");
  const [unlimitedBudget, setUnlimitedBudget] = useState(false);
  const [modelMaxBudget, setModelMaxBudget] = useSeededState<ModelMaxBudget>(
    userData.user_id,
    () => userData.user_info?.model_max_budget ?? {},
  );
  const schema = useMemo(() => userEditSchema(unlimitedBudget, t), [unlimitedBudget, t]);
  const form = useZodForm(schema, {
    defaultValues: toFormValues(userData, objectPermission, isBulkEdit, canEditMcpPermissions),
  });

  const revalidateField = (name: "tpm_limit" | "rpm_limit" | "user_alias" | "max_budget") => {
    window.setTimeout(() => {
      void form.trigger(name);
    }, 0);
  };

  React.useEffect(() => {
    const maxBudget = userData.user_info?.max_budget;
    setUnlimitedBudget(maxBudget === null || maxBudget === undefined);
    form.reset(toFormValues(userData, objectPermission, isBulkEdit, canEditMcpPermissions));
  }, [userData, objectPermission, canEditMcpPermissions, isBulkEdit, form]);

  const handleUnlimitedBudgetChange = (checked: boolean) => {
    setUnlimitedBudget(checked);
    if (checked) {
      form.setValue("max_budget", "");
    }
  };

  const handleSubmit = (values: UserEditFormValues) => {
    const metadata = parseMetadata(values.metadata);
    if (!metadata.ok) {
      form.setError("metadata", { message: metadataValidationMessage() });
      form.setFocus("metadata");
      return;
    }

    const { tpm_limit: tpmLimitInput, rpm_limit: rpmLimitInput, ...formValues } = values;
    const modelBudgets = modelMaxBudgetUpdate(modelMaxBudget, userData.user_info?.model_max_budget);
    const tpmLimit = changedLimit(tpmLimitInput, userData.user_info?.tpm_limit);
    const rpmLimit = changedLimit(rpmLimitInput, userData.user_info?.rpm_limit);
    const payload = {
      ...formValues,
      ...("metadata" in values ? { metadata: metadata.value } : {}),
      ...(modelBudgets !== undefined && { model_max_budget: modelBudgets }),
      ...(tpmLimit !== undefined && { tpm_limit: tpmLimit }),
      ...(rpmLimit !== undefined && { rpm_limit: rpmLimit }),
      max_budget:
        unlimitedBudget || values.max_budget === "" || values.max_budget === undefined ? null : values.max_budget,
    };
    onSubmit(payload);
  };

  const modelOptions = [
    { label: i18n.t("userEditView.allProxyModels", { defaultValue: "All Proxy Models" }), value: "all-proxy-models" },
    {
      label: i18n.t("userEditView.noDefaultModels", { defaultValue: "No Default Models" }),
      value: "no-default-models",
    },
    ...userModels.map((model) => ({ label: getModelDisplayName(model), value: model })),
  ];

  const roleOptions = Object.entries(possibleUIRoles ?? {}).map(([role, { ui_label, description }]) => ({
    value: role,
    label: roleLabel(role, ui_label),
    description: roleDescription(role, description),
  }));

  return (
    <TooltipProvider>
      <form onSubmit={form.handleSubmit(handleSubmit)}>
        <FieldGroup>
          {!isBulkEdit && (
            <FormField
              control={form.control}
              name="user_id"
              label={i18n.t("userEditView.userIdLabel", { defaultValue: "User ID" })}
            >
              {({ ref, value, ...control }) => <Input {...control} ref={ref} value={value ?? ""} disabled />}
            </FormField>
          )}

          {!isBulkEdit && (
            <FormField
              control={form.control}
              name="user_email"
              label={i18n.t("userEditView.emailLabel", { defaultValue: "Email" })}
            >
              {({ ref, value, ...control }) => <Input {...control} ref={ref} value={value ?? ""} />}
            </FormField>
          )}

          <FormField
            control={form.control}
            name="user_alias"
            label={i18n.t("userEditView.userAliasLabel", { defaultValue: "User Alias" })}
            description={i18n.t("userEditView.userAliasLimit", {
              defaultValue: "Up to {{max}} characters",
              max: MAX_ALIAS_LENGTH,
            })}
          >
            {({ ref, value, onChange, ...control }) => (
              <Input
                {...control}
                ref={ref}
                value={value ?? ""}
                maxLength={MAX_ALIAS_LENGTH}
                onChange={(event) => {
                  onChange(event);
                  revalidateField("user_alias");
                }}
              />
            )}
          </FormField>

          <FormField
            control={form.control}
            name="user_role"
            label={labelWithHint(
              i18n.t("userEditView.globalProxyRoleLabel", { defaultValue: "Global Proxy Role" }),
              i18n.t("userEditView.globalProxyRoleTooltip", {
                defaultValue:
                  "This is the role that the user will globally on the proxy. This role is independent of any team/org specific roles.",
              }),
            )}
          >
            {({ id, value, onChange }) => (
              <Select
                items={roleOptions}
                value={value === undefined || value === "" ? null : value}
                onValueChange={(selected: string | null) => onChange(selected ?? undefined)}
              >
                <SelectTrigger id={id} className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {roleOptions.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      <span>{option.label}</span>
                      <span className="ml-2 text-xs text-muted-foreground">{option.description}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </FormField>

          <FormField
            control={form.control}
            name="models"
            label={labelWithHint(
              i18n.t("userEditView.personalModelsLabel", { defaultValue: "Personal Models" }),
              i18n.t("userEditView.personalModelsTooltip", {
                defaultValue:
                  "Select which models this user can access outside of team-scope. Choose 'All Proxy Models' to grant access to all models available on the proxy.",
              }),
            )}
          >
            {({ value, onChange }) => (
              <MultiSelect
                options={modelOptions}
                value={value}
                onValueChange={onChange}
                placeholder={i18n.t("userEditView.selectModelsPlaceholder", { defaultValue: "Select models" })}
                disabled={!all_admin_roles.includes(userRole || "")}
              />
            )}
          </FormField>

          <FormField
            control={form.control}
            name="max_budget"
            label={
              <>
                {i18n.t("userEditView.max-budget-cny", { defaultValue: "Max Budget (CNY)" })}
                <label className="ml-3 inline-flex items-center gap-2 font-normal">
                  <Checkbox checked={unlimitedBudget} onCheckedChange={handleUnlimitedBudgetChange} />
                  {i18n.t("userEditView.unlimitedBudget", { defaultValue: "Unlimited Budget" })}
                </label>
              </>
            }
          >
            {({ ref, value, onChange, ...control }) => (
              <Input
                {...control}
                ref={ref}
                type="number"
                step={0.01}
                value={value ?? ""}
                maxLength={MAX_LIMIT_DIGITS}
                onChange={(event) => {
                  onChange(clampAmountText(event.target.value));
                  revalidateField("max_budget");
                }}
                onWheel={(event) => event.currentTarget.blur()}
                placeholder={i18n.t("shared.numericalInput.placeholder", { defaultValue: "Enter a numerical value" })}
                disabled={unlimitedBudget}
              />
            )}
          </FormField>

          <FormField
            control={form.control}
            name="budget_duration"
            label={i18n.t("userEditView.resetBudgetLabel", { defaultValue: "Reset Budget" })}
          >
            {({ id, value, onChange }) => (
              <BudgetDurationDropdown
                id={id}
                value={value}
                onChange={onChange}
                placeholder={i18n.t("defaultUserSettingsForm.budgetDuration.noReset", { defaultValue: "No reset" })}
              />
            )}
          </FormField>

          {!isBulkEdit && (
            <>
              <FormField
                control={form.control}
                name="tpm_limit"
                label={labelWithHint(
                  i18n.t("userEditView.tpmLimitLabel", { defaultValue: "TPM Limit" }),
                  i18n.t("userEditView.tpmLimitTooltip", {
                    defaultValue:
                      "Applies across all keys owned by this user. Team and key limits still apply as ceilings.",
                  }),
                )}
              >
                {({ ref, value, onChange, ...control }) => (
                  <Input
                    {...control}
                    ref={ref}
                    type="number"
                    min={0}
                    step={1}
                    maxLength={TPM_LIMIT_DIGITS}
                    value={value ?? ""}
                    onChange={(event) => {
                      onChange(clampBoundedLimitText(event.target.value, TPM_BOUNDS));
                      revalidateField("tpm_limit");
                    }}
                    onWheel={(event) => event.currentTarget.blur()}
                    placeholder={i18n.t("userEditView.unlimitedPlaceholder", { defaultValue: "Unlimited" })}
                  />
                )}
              </FormField>

              <FormField
                control={form.control}
                name="rpm_limit"
                label={labelWithHint(
                  i18n.t("userEditView.rpmLimitLabel", { defaultValue: "RPM Limit" }),
                  i18n.t("userEditView.rpmLimitTooltip", {
                    defaultValue:
                      "Applies across all keys owned by this user. Team and key limits still apply as ceilings.",
                  }),
                )}
              >
                {({ ref, value, onChange, ...control }) => (
                  <Input
                    {...control}
                    ref={ref}
                    type="number"
                    min={0}
                    step={1}
                    maxLength={RPM_LIMIT_DIGITS}
                    value={value ?? ""}
                    onChange={(event) => {
                      onChange(clampBoundedLimitText(event.target.value, RPM_BOUNDS));
                      revalidateField("rpm_limit");
                    }}
                    onWheel={(event) => event.currentTarget.blur()}
                    placeholder={i18n.t("userEditView.unlimitedPlaceholder", { defaultValue: "Unlimited" })}
                  />
                )}
              </FormField>
            </>
          )}

          {/* Bulk edit forwards a fixed field list and has no single stored budget to
              diff against, so the editor would silently discard whatever was typed. */}
          {!isBulkEdit && (
            <ModelMaxBudgetField
              key={userData.user_id}
              premiumUser={premiumUser}
              value={modelMaxBudget}
              onChange={setModelMaxBudget}
              availableModels={userModels}
              usage={userData.user_info?.model_max_budget_usage}
              hint={i18n.t("userEditView.modelMaxBudgetHint", {
                defaultValue:
                  "Cap this user's spend on individual models, each with its own reset window. Applies across every key the user holds.",
              })}
            />
          )}

          <FormField
            control={form.control}
            name="metadata"
            label={i18n.t("userEditView.metadataLabel", { defaultValue: "Metadata" })}
          >
            {({ ref, value, ...control }) => (
              <Textarea
                {...control}
                ref={ref}
                value={value ?? ""}
                rows={4}
                placeholder={i18n.t("userEditView.metadataPlaceholder", { defaultValue: "Enter metadata as JSON" })}
              />
            )}
          </FormField>

          {canEditMcpPermissions && (
            <>
              <FormField
                control={form.control}
                name="mcp_servers_and_groups"
                label={labelWithHint(
                  i18n.t("userEditView.mcpServersLabel", { defaultValue: "MCP Servers / Access Groups" }),
                  i18n.t("userEditView.mcpServersTooltip", {
                    defaultValue:
                      "Caps which MCP servers, access groups, and tools this user may reach. Every key the user holds is limited to this set.",
                  }),
                )}
              >
                {({ value, onChange }) => (
                  <MCPServerSelector
                    onChange={onChange}
                    value={value}
                    accessToken={accessToken || ""}
                    placeholder={i18n.t("oldTeams.form.allowedMcpServersPlaceholder", {
                      defaultValue: "Select MCP servers or access groups (optional)",
                    })}
                  />
                )}
              </FormField>

              <MCPToolPermissions
                accessToken={accessToken || ""}
                selectedServers={form.watch("mcp_servers_and_groups")?.servers || []}
                selectedAccessGroups={form.watch("mcp_servers_and_groups")?.accessGroups || []}
                selectedToolsets={form.watch("mcp_servers_and_groups")?.toolsets || []}
                toolPermissions={form.watch("mcp_tool_permissions") || {}}
                onChange={(toolPerms) => form.setValue("mcp_tool_permissions", toolPerms)}
              />
            </>
          )}
        </FieldGroup>

        <div className="mt-6 flex justify-end gap-2">
          <Button variant="secondary" type="button" onClick={onCancel}>
            {i18n.t("common.cancel", { defaultValue: "Cancel" })}
          </Button>
          <Button type="submit">{i18n.t("userEditView.saveChangesButton", { defaultValue: "Save Changes" })}</Button>
        </div>
      </form>
    </TooltipProvider>
  );
}
