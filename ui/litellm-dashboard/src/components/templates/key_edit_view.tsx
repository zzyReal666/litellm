import { canDetachKeyProject, KeyProjectField } from "./KeyProjectField";
import GuardrailSelector from "@/components/guardrails/GuardrailSelector";
import { useOrganizations } from "@/app/(dashboard)/hooks/organizations/useOrganizations";
import { useUISettings } from "@/app/(dashboard)/hooks/uiSettings/useUISettings";
import PolicySelector from "@/components/policies/PolicySelector";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { TooltipProvider } from "@/components/ui/tooltip";
import { UiLoadingSpinner } from "@/components/ui/ui-loading-spinner";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { FormField } from "@/components/shared/form/FormField";
import React, { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { hasCapability } from "../../utils/capabilities";
import { isProxyAdminRole, rolesWithWriteAccess } from "../../utils/roles";
import AccessGroupSelector from "../common_components/AccessGroupSelector";
import BudgetDurationDropdown from "../common_components/budget_duration_dropdown";
import { mapInternalToDisplayNames } from "../callback_info_helpers";
import KeyLifecycleSettings from "../common_components/KeyLifecycleSettings";
import PassThroughRoutesSelector from "../common_components/PassThroughRoutesSelector";
import RateLimitTypeFormItem from "../common_components/RateLimitTypeFormItem";
import OrganizationDropdown from "../common_components/OrganizationDropdown";
import RouterSettingsAccordion, { RouterSettingsAccordionRef } from "../common_components/RouterSettingsAccordion";
import { routerSettingsEditorValue, routerSettingsUpdate } from "../common_components/routerSettingsPayload";
import { estimateTooltips, withNormalizedEstimates } from "./estimatedOutputTokens";
import {
  currentValuePlaceholder,
  keyTypeFromRoutes,
  modelSentinelOptions,
  parseAllowedRoutes,
} from "./keyEditFieldNormalizers";
import { KeyAgentAndSkillFields, KeyBudgetNumberField, KeyTypeSelect, labelWithHint } from "./KeyEditViewControls";
import {
  KeyEditFormValues,
  keyEditFormSchema,
  McpServersAndGroups,
  toKeyEditFormValues,
  toSubmittedValues,
} from "./keyEditFormValues";
import { BudgetFallbacksEditor } from "../key_team_helpers/BudgetFallbacksEditor";
import { ModelMaxBudgetField } from "../key_team_helpers/ModelMaxBudgetEditor";
import { useModelMaxBudgetField } from "../key_team_helpers/useModelMaxBudgetField";
import {
  BudgetWindowEntry,
  BudgetWindowsEditor,
  budgetWindowAmountRangeMessage,
  hasInvalidBudgetWindow,
} from "../key_team_helpers/BudgetWindowsEditor";
import {
  invalidTagRateLimitRow,
  TagRateLimitEditor,
  TagRateLimitEntry,
  tagLimitsToRows,
  tagRpmLimitRangeMessage,
  tagRowsToLimits,
} from "../key_team_helpers/TagRateLimitEditor";
import { excludeProxyWideSentinel, hasAllModelsSentinel } from "../key_team_helpers/fetch_available_models_team_key";
import { KeyResponse } from "../key_team_helpers/key_list";
import MCPServerSelector from "../mcp_server_management/MCPServerSelector";
import MCPToolPermissions from "../mcp_server_management/MCPToolPermissions";
import { toast } from "@/lib/toast";
import { getPromptsList, modelAvailableCall, tagListCall } from "../networking";
import { fetchTeamModels } from "../organisms/create_key_button";
import NumericalInput from "../shared/numerical_input";
import { MultiSelect } from "../shared/MultiSelect";
import { TagsInput } from "@/app/(dashboard)/guardrails/_components/content_filter/TagsInput";
import { Tag } from "../tag_management/types";
import EditLoggingSettings from "../team/EditLoggingSettings";
import { useZodForm } from "@/lib/forms/useZodForm";
import { PARALLEL_REQUESTS_DIGITS, RPM_LIMIT_DIGITS, TPM_LIMIT_DIGITS } from "@/lib/forms/rateLimitField";
import { modelLabel } from "@/lib/modelLabels";
import VectorStoreSelector from "../vector_store_management/VectorStoreSelector";

interface KeyEditViewProps {
  keyData: KeyResponse;
  onCancel: () => void;
  onSubmit: (values: any) => Promise<void>;
  teams?: any[] | null;
  accessToken: string | null;
  userID: string | null;
  userRole: string | null;
  premiumUser?: boolean;
}

const NON_NEGATIVE_NUMERIC_FIELDS = [
  "max_budget",
  "soft_budget",
  "tpm_limit",
  "rpm_limit",
  "tpd_limit",
  "max_parallel_requests",
  "default_estimated_output_tokens",
] as const;

const parseNonNegativeNumber = (raw: unknown): number | null => {
  if (raw === null || raw === undefined || String(raw).trim() === "") {
    return null;
  }
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
};

const isInvalidNonNegative = (raw: unknown): boolean =>
  raw !== null && raw !== undefined && String(raw).trim() !== "" && parseNonNegativeNumber(raw) === null;

const JSON_OBJECT_FIELDS = ["model_tpm_limit", "model_rpm_limit"] as const;

const isValidJsonObjectField = (raw: string | null | undefined): boolean => {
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

const MAX_KEY_ALIAS_LENGTH = 255;

export function KeyEditView({
  keyData,
  onCancel,
  onSubmit,
  teams,
  accessToken,
  userID,
  userRole,
  premiumUser = false,
}: KeyEditViewProps) {
  const { t } = useTranslation();
  const canEditGuardrails = premiumUser || (userRole != null && rolesWithWriteAccess.includes(userRole));
  const canViewPolicies = hasCapability(userRole, "viewPolicies");
  const canViewPrompts = hasCapability(userRole, "viewPrompts");
  const canEditEstimates = userRole != null && isProxyAdminRole(userRole);
  const estimateTooltip = estimateTooltips(canEditEstimates);
  const form = useZodForm<KeyEditFormValues, KeyEditFormValues>(keyEditFormSchema, {
    defaultValues: toKeyEditFormValues(keyData),
  });

  const revalidateField = (name: keyof KeyEditFormValues) => {
    window.setTimeout(() => {
      void form.trigger(name);
    }, 0);
  };
  const [promptsList, setPromptsList] = useState<string[]>([]);
  const [tagsList, setTagsList] = useState<Record<string, Tag>>({});
  const team = teams?.find((team) => team.team_id === keyData.team_id);
  const [availableModels, setAvailableModels] = useState<string[]>([]);
  const [disabledCallbacks, setDisabledCallbacks] = useState<string[]>(
    Array.isArray(keyData.metadata?.litellm_disabled_callbacks)
      ? mapInternalToDisplayNames(keyData.metadata.litellm_disabled_callbacks)
      : [],
  );
  const [selectedOrganizationId, setSelectedOrganizationId] = useState<string | null>(keyData.organization_id || null);
  const [autoRotationEnabled, setAutoRotationEnabled] = useState<boolean>(keyData.auto_rotate || false);
  const [rotationInterval, setRotationInterval] = useState<string>(keyData.rotation_interval || "");
  const [neverExpire, setNeverExpire] = useState<boolean>(!keyData.expires);
  const [isKeySaving, setIsKeySaving] = useState(false);
  const [budgetLimits, setBudgetLimits] = useState<BudgetWindowEntry[]>(
    Array.isArray(keyData.budget_limits) ? keyData.budget_limits : [],
  );
  const [tagRateLimits, setTagRateLimits] = useState<TagRateLimitEntry[]>(
    tagLimitsToRows(keyData.metadata?.tag_rpm_limit),
  );
  const [budgetFallbacks, setBudgetFallbacks] = useState<Record<string, string[]>>(
    keyData.budget_fallbacks && typeof keyData.budget_fallbacks === "object" ? keyData.budget_fallbacks : {},
  );
  const modelBudget = useModelMaxBudgetField(keyData.token, keyData.model_max_budget);
  const routerSettingsRef = useRef<RouterSettingsAccordionRef>(null);
  const keyTypeFieldId = React.useId();
  const { data: organizations, isLoading: isOrganizationsLoading } = useOrganizations();
  const { data: uiSettingsData } = useUISettings();
  const enableProjectsUI = Boolean(uiSettingsData?.values?.enable_projects_ui);
  const hasProject = Boolean(keyData.project_id);
  const detachProject = hasProject && form.watch("project_id") === null;
  const canDetachProject = canDetachKeyProject(team, organizations, userID, userRole);

  const allowedRoutesValue = form.watch("allowed_routes");
  const selectedModels = (form.watch("models") as string[] | undefined) ?? [];
  const allowedRoutes = parseAllowedRoutes(allowedRoutesValue);
  const isModelsDisabled = allowedRoutes.includes("management_routes") || allowedRoutes.includes("info_routes");
  const mcpSelection = form.watch("mcp_servers_and_groups") as
    | { servers?: string[]; accessGroups?: string[]; toolsets?: string[] }
    | undefined;
  const mcpToolPermissions = form.watch("mcp_tool_permissions");

  useEffect(() => {
    const fetchModels = async () => {
      if (!userID || !userRole || !accessToken) return;

      try {
        if (keyData.team_id === null) {
          // Fetch user models if no team
          const model_available = await modelAvailableCall(accessToken, userID, userRole);
          const available_model_names = model_available["data"].map((element: { id: string }) => element.id);
          setAvailableModels(excludeProxyWideSentinel(available_model_names));
        } else if (team?.team_id) {
          // Fetch team models if team exists
          const models = await fetchTeamModels(userID, userRole, accessToken, team.team_id);
          setAvailableModels(excludeProxyWideSentinel(Array.from(new Set([...team.models, ...models]))));
        }
      } catch (error) {
        console.error("Error fetching models:", error);
      }
    };

    const fetchPrompts = async () => {
      if (!accessToken) return;
      try {
        const response = await getPromptsList(accessToken);
        setPromptsList(Array.from(new Set(response.prompts.map((prompt) => prompt.prompt_id))));
      } catch (error) {
        console.error("Failed to fetch prompts:", error);
      }
    };

    if (canViewPrompts) fetchPrompts();
    fetchModels();
  }, [userID, userRole, accessToken, team, keyData.team_id, canViewPrompts]);

  // Sync disabled callbacks with form when component mounts
  useEffect(() => {
    form.setValue("disabled_callbacks", disabledCallbacks);
  }, [form, disabledCallbacks]);

  useEffect(() => {
    form.reset(toKeyEditFormValues(keyData));
  }, [keyData, form]);

  // Sync auto-rotation state with form values
  useEffect(() => {
    form.setValue("auto_rotate", autoRotationEnabled);
  }, [autoRotationEnabled, form]);

  useEffect(() => {
    if (rotationInterval) {
      form.setValue("rotation_interval", rotationInterval);
    }
  }, [rotationInterval, form]);

  // Fetch tags for selector
  useEffect(() => {
    const fetchTags = async () => {
      if (!accessToken) return;
      try {
        const response = await tagListCall(accessToken);
        setTagsList(response);
      } catch (error) {
        toast.fromError(
          t("templates.keyEditView.errorFetchingTags", {
            defaultValue: "Error fetching tags: {{error}}",
            error: String(error),
          }),
        );
      }
    };
    fetchTags();
  }, [accessToken]);

  const handleSubmit = async (values: any) => {
    if (typeof values.key_alias === "string" && values.key_alias.length > MAX_KEY_ALIAS_LENGTH) {
      form.setError("key_alias", {
        message: t("templates.keyEditView.aliasTooLong", {
          defaultValue: "Key alias must be {{max}} characters or fewer",
          max: MAX_KEY_ALIAS_LENGTH,
        }),
      });
      form.setFocus("key_alias");
      return;
    }
    const invalidNumericField = NON_NEGATIVE_NUMERIC_FIELDS.find((field) => isInvalidNonNegative(values[field]));
    if (invalidNumericField !== undefined) {
      form.setError(invalidNumericField, {
        message: t("templates.keyEditView.invalidNonNegativeNumber", {
          defaultValue: "Enter a non-negative number, or leave empty for unlimited",
        }),
      });
      form.setFocus(invalidNumericField);
      return;
    }
    const invalidJsonField = JSON_OBJECT_FIELDS.find((field) => !isValidJsonObjectField(values[field]));
    if (invalidJsonField !== undefined) {
      form.setError(invalidJsonField, {
        message: t("templates.keyEditView.invalidJsonObject", {
          defaultValue: 'Enter a valid JSON object, for example {"gpt-4": 1000}',
        }),
      });
      form.setFocus(invalidJsonField);
      return;
    }
    if (!isValidJsonObjectField(values.metadata)) {
      form.setError("metadata", {
        message: t("templates.keyEditView.metadataInvalidJson", {
          defaultValue: "Metadata must be a valid JSON object",
        }),
      });
      form.setFocus("metadata");
      return;
    }
    if (hasInvalidBudgetWindow(budgetLimits)) {
      toast.fromError(budgetWindowAmountRangeMessage(t));
      return;
    }
    if (invalidTagRateLimitRow(tagRateLimits) !== undefined) {
      toast.fromError(tagRpmLimitRangeMessage(t));
      return;
    }
    try {
      setIsKeySaving(true);

      // Parse allowed_routes from comma-separated string to array
      if (typeof values.allowed_routes === "string") {
        const trimmedInput = values.allowed_routes.trim();
        if (trimmedInput === "") {
          values.allowed_routes = [];
        } else {
          values.allowed_routes = trimmedInput
            .split(",")
            .map((route: string) => route.trim())
            .filter((route: string) => route.length > 0);
        }
      }
      // If it's already an array (shouldn't happen, but handle it), keep as is

      // Backend rejects non-empty allowed_routes from non-admins, so re-sending
      // an unchanged value 403s a team admin. Set compare tolerates reorder.
      const originalRoutesSet = new Set<string>(Array.isArray(keyData.allowed_routes) ? keyData.allowed_routes : []);
      const submittedRoutesSet = new Set<string>(Array.isArray(values.allowed_routes) ? values.allowed_routes : []);
      const allowedRoutesUnchanged =
        originalRoutesSet.size === submittedRoutesSet.size &&
        [...submittedRoutesSet].every((r) => originalRoutesSet.has(r));
      if (allowedRoutesUnchanged) {
        delete values.allowed_routes;
      }

      if (neverExpire) {
        values.duration = null;
      }

      if (keyData.budget_duration && !values.budget_duration) {
        values.budget_duration = null;
      }

      // Reconcile multi-window budget limits from the editor state, dropping
      // incomplete entries (no max_budget). The backend treats any budget_limits
      // in a /key/update request as an admin-only budget change, so re-sending
      // the stored windows on an unrelated edit 403s a non-admin key owner
      // (issue #33246). Only send the field when the user actually changed the
      // windows, mirroring how allowed_routes is dropped above when unchanged:
      // compare on (duration, cap), ignoring server-owned reset_at and order.
      // Sending [] clears every window, so send it only when the user removed
      // the last one; otherwise leave the field off (JSON.stringify drops the
      // undefined key) so an unchanged or incomplete editor state never touches
      // storage.
      const windowSignature = (windows: Array<{ budget_duration: string; max_budget: number | null }> | undefined) =>
        (windows ?? [])
          .filter((w) => w.budget_duration && w.max_budget !== null && w.max_budget !== undefined)
          .map((w) => `${w.budget_duration}:${w.max_budget}`)
          .sort()
          .join("|");
      const validWindows = budgetLimits.filter(
        (w) => w.budget_duration && w.max_budget !== null && w.max_budget !== undefined,
      );
      const budgetLimitsUnchanged = windowSignature(keyData.budget_limits) === windowSignature(validWindows);
      if (budgetLimitsUnchanged) {
        // no-op: leave budget_limits off the payload
      } else if (validWindows.length > 0) {
        values.budget_limits = validWindows;
      } else if (budgetLimits.length === 0) {
        values.budget_limits = [];
      }

      // Always send the current per-tag limit map so removing every row
      // clears the stored limits ({} overwrites the metadata field).
      const { tag_rpm_limit } = tagRowsToLimits(tagRateLimits);
      values.tag_rpm_limit = tag_rpm_limit;

      const hadExistingFallbacks = keyData.budget_fallbacks != null && Object.keys(keyData.budget_fallbacks).length > 0;
      if (Object.keys(budgetFallbacks).length > 0) {
        values.budget_fallbacks = budgetFallbacks;
      } else if (hadExistingFallbacks) {
        values.budget_fallbacks = {};
      }

      modelBudget.applyTo(values);

      const routerSettings = routerSettingsUpdate(
        routerSettingsRef.current?.getValue()?.router_settings,
        keyData.router_settings,
      );
      if (routerSettings) {
        values.router_settings = routerSettings;
      }

      await onSubmit(
        withNormalizedEstimates({
          ...values,
          ...(detachProject && enableProjectsUI && canDetachProject ? { project_id: null } : {}),
        }),
      );
    } finally {
      setIsKeySaving(false);
    }
  };

  const handleOrganizationChange = (setField: (value: string | null) => void, orgId: string | null) => {
    setField(orgId);
    setSelectedOrganizationId(orgId);
    form.setValue("team_id", null);
  };

  const handleTeamChange = (setField: (value: string | null) => void, teamId: string | null) => {
    setField(teamId);
    const selectedTeam = teams?.find((t) => t.team_id === teamId) || null;
    if (selectedTeam?.organization_id) {
      setSelectedOrganizationId(selectedTeam.organization_id);
      form.setValue("organization_id", selectedTeam.organization_id);
    } else if (!teamId) {
      setSelectedOrganizationId(null);
      form.setValue("organization_id", null);
    }
  };

  const handleDisabledCallbacksChange = (internalValues: string[]) => {
    setDisabledCallbacks(mapInternalToDisplayNames(internalValues));
    form.setValue("disabled_callbacks", internalValues);
  };

  const modelOptions = [
    ...modelSentinelOptions(keyData.team_id, team != null),
    ...availableModels.map((model) => ({
      value: model,
      label: modelLabel(model),
      disabled: hasAllModelsSentinel(selectedModels),
    })),
  ];

  const visibleTeams = selectedOrganizationId
    ? teams?.filter((t) => t.organization_id === selectedOrganizationId)
    : teams;

  return (
    <TooltipProvider>
      <form
        onSubmit={form.handleSubmit((values) =>
          handleSubmit(toSubmittedValues(values, { canViewPolicies, canViewPrompts })),
        )}
      >
        <FieldGroup>
          <FormField
            control={form.control}
            name="key_alias"
            label={t("templates.keyEditView.keyAlias", { defaultValue: "Key Alias" })}
          >
            {(field) => <Input {...field} value={(field.value as string | undefined) ?? ""} />}
          </FormField>

          <FormField
            control={form.control}
            name="models"
            label={t("templates.keyEditView.models", { defaultValue: "Models" })}
            description={
              isModelsDisabled
                ? t("templates.keyEditView.modelsDisabled", {
                    defaultValue: "Models field is disabled for this key type",
                  })
                : undefined
            }
          >
            {({ value, onChange, id }) => (
              <MultiSelect
                id={id}
                options={modelOptions}
                value={isModelsDisabled ? [] : (value as string[] | undefined) ?? []}
                onValueChange={(next) => {
                  if (next.includes("all-team-models")) {
                    onChange(["all-team-models"]);
                  } else if (next.includes("all-proxy-models")) {
                    onChange(["all-proxy-models"]);
                  } else {
                    onChange(next);
                  }
                }}
                disabled={isModelsDisabled}
                placeholder={t("templates.keyEditView.selectModels", { defaultValue: "Select models" })}
              />
            )}
          </FormField>

          <Field>
            <FieldLabel htmlFor={keyTypeFieldId}>
              {t("templates.keyEditView.keyType", { defaultValue: "Key Type" })}
            </FieldLabel>
            <KeyTypeSelect
              id={keyTypeFieldId}
              value={keyTypeFromRoutes(allowedRoutes)}
              onChange={(value) => {
                switch (value) {
                  case "default":
                    form.setValue("allowed_routes", "");
                    break;
                  case "llm_api":
                    form.setValue("allowed_routes", "llm_api_routes");
                    break;
                  case "management":
                    form.setValue("allowed_routes", "management_routes");
                    form.setValue("models", []);
                    break;
                }
              }}
            />
          </Field>

          <FormField
            control={form.control}
            name="allowed_routes"
            label={labelWithHint(
              t("templates.keyEditView.allowedRoutes", { defaultValue: "Allowed Routes" }),
              t("templates.keyEditView.allowedRoutesTooltip", {
                defaultValue:
                  "List of allowed routes for the key (comma-separated). Can be specific routes (e.g., '/chat/completions') or route patterns (e.g., 'llm_api_routes', 'management_routes', '/keys/*'). Leave empty to allow all routes.",
              }),
            )}
          >
            {(field) => (
              <Input
                {...field}
                value={(field.value as string | undefined) ?? ""}
                placeholder={t("templates.keyEditView.allowedRoutesPlaceholder", {
                  defaultValue:
                    "Enter allowed routes (comma-separated). Special values: llm_api_routes, management_routes. Examples: llm_api_routes, /chat/completions, /keys/*. Leave empty to allow all routes",
                })}
              />
            )}
          </FormField>

          <KeyBudgetNumberField
            control={form.control}
            name="max_budget"
            onValueChange={() => revalidateField("max_budget")}
            label={t("templates.keyEditView.maxBudget", { defaultValue: "Max Budget (USD)" })}
            placeholder={t("templates.keyEditView.enterNumericalValue", { defaultValue: "Enter a numerical value" })}
          />

          <KeyBudgetNumberField
            control={form.control}
            name="soft_budget"
            onValueChange={() => revalidateField("soft_budget")}
            label={t("templates.keyEditView.softBudgetLabel", { defaultValue: "Soft Budget (USD)" })}
            placeholder={t("templates.keyEditView.softBudgetPlaceholder", {
              defaultValue: "Get alerts when spend crosses this value, without blocking requests",
            })}
          />

          <FormField
            control={form.control}
            name="budget_duration"
            label={t("templates.keyEditView.resetBudget", { defaultValue: "Reset Budget" })}
          >
            {({ value, onChange, id }) => (
              <BudgetDurationDropdown
                id={id}
                value={value as string | null}
                onChange={(next) => onChange(next ?? null)}
                placeholder={t("templates.keyEditView.resetBudgetPlaceholder", { defaultValue: "Never resets" })}
              />
            )}
          </FormField>

          <Field>
            <FieldLabel>
              {labelWithHint(
                t("templates.keyEditView.budgetWindows", { defaultValue: "Budget Windows" }),
                t("templates.keyEditView.budgetWindowsTooltip", {
                  defaultValue:
                    "Set multiple independent budget windows (e.g., hourly $10 AND monthly $200). Each window tracks spend separately and resets on its own schedule.",
                }),
              )}
            </FieldLabel>
            <BudgetWindowsEditor value={budgetLimits} onChange={setBudgetLimits} />
          </Field>

          <ModelMaxBudgetField
            key={keyData.token}
            premiumUser={premiumUser}
            value={modelBudget.value}
            onChange={modelBudget.setValue}
            availableModels={availableModels}
            usage={keyData.model_max_budget_usage}
            hint={t("templates.keyEditView.modelMaxBudgetHint", {
              defaultValue:
                "Cap spend on individual models, each with its own reset window. Enforced across every request this key makes.",
            })}
          />

          <Field>
            <FieldLabel>
              {labelWithHint(
                t("templates.keyEditView.budgetFallbacks", { defaultValue: "Budget Fallbacks" }),
                t("templates.keyEditView.budgetFallbacksTooltip", {
                  defaultValue:
                    "When a model exceeds its per-model budget, requests automatically reroute to fallback models instead of failing",
                }),
              )}
            </FieldLabel>
            <BudgetFallbacksEditor
              value={budgetFallbacks}
              onChange={setBudgetFallbacks}
              availableModels={availableModels}
            />
          </Field>

          <FormField
            control={form.control}
            name="tpm_limit"
            label={t("templates.keyEditView.tpmLimit", { defaultValue: "TPM Limit" })}
          >
            {({ ref: _ref, ...field }) => (
              <NumericalInput
                {...field}
                value={field.value ?? ""}
                min={0}
                maxLength={TPM_LIMIT_DIGITS}
                onChange={(event: React.ChangeEvent<HTMLInputElement>) => {
                  field.onChange(event);
                  revalidateField("tpm_limit");
                }}
              />
            )}
          </FormField>

          <FormField control={form.control} name="tpm_limit_type">
            {({ value, onChange, id }) => (
              <RateLimitTypeFormItem
                id={id}
                type="tpm"
                name="tpm_limit_type"
                showDetailedDescriptions={false}
                value={value as string | null}
                onChange={onChange}
              />
            )}
          </FormField>

          <FormField
            control={form.control}
            name="rpm_limit"
            label={t("templates.keyEditView.rpmLimit", { defaultValue: "RPM Limit" })}
          >
            {({ ref: _ref, ...field }) => (
              <NumericalInput
                {...field}
                value={field.value ?? ""}
                min={0}
                maxLength={RPM_LIMIT_DIGITS}
                onChange={(event: React.ChangeEvent<HTMLInputElement>) => {
                  field.onChange(event);
                  revalidateField("rpm_limit");
                }}
              />
            )}
          </FormField>

          <FormField control={form.control} name="rpm_limit_type">
            {({ value, onChange, id }) => (
              <RateLimitTypeFormItem
                id={id}
                type="rpm"
                name="rpm_limit_type"
                showDetailedDescriptions={false}
                value={value as string | null}
                onChange={onChange}
              />
            )}
          </FormField>

          <FormField
            control={form.control}
            name="throttle_on_budget_exceeded"
            label={labelWithHint(
              t("templates.keyEditView.throttleOnBudgetExceeded", { defaultValue: "Throttle on budget exceeded" }),
              t("templates.keyEditView.throttleOnBudgetExceededTooltip", {
                defaultValue:
                  "When this key exceeds its max budget, throttle its TPM/RPM to the globally configured percentage instead of blocking access entirely. Requires budget_exceeded_throttle_percentage in litellm_settings and a TPM/RPM limit on the key.",
              }),
            )}
          >
            {({ value, onChange, ref: _ref, ...field }) => (
              <Switch {...field} checked={Boolean(value)} onCheckedChange={onChange} />
            )}
          </FormField>

          <FormField
            control={form.control}
            name="enable_prompt_caching"
            label={labelWithHint(
              t("templates.keyEditView.enablePromptCaching", { defaultValue: "Enable Prompt Caching" }),
              t("templates.keyEditView.enablePromptCachingTooltip", {
                defaultValue:
                  "Automatically add prompt caching breakpoints (cache_control markers) to requests made with this key, cutting input cost on repeated prompts. Applies to Anthropic and Bedrock Claude models; requests that already set their own cache_control markers are left untouched.",
              }),
            )}
          >
            {({ value, onChange, ref: _ref, ...field }) => (
              <Switch {...field} checked={Boolean(value)} onCheckedChange={onChange} />
            )}
          </FormField>

          <FormField
            control={form.control}
            name="max_parallel_requests"
            label={t("templates.keyEditView.maxParallelRequests", { defaultValue: "Max Parallel Requests" })}
          >
            {({ ref: _ref, ...field }) => (
              <NumericalInput
                {...field}
                value={field.value ?? ""}
                min={0}
                maxLength={PARALLEL_REQUESTS_DIGITS}
                onChange={(event: React.ChangeEvent<HTMLInputElement>) => {
                  field.onChange(event);
                  revalidateField("max_parallel_requests");
                }}
              />
            )}
          </FormField>

          <FormField
            control={form.control}
            name="model_tpm_limit"
            label={t("templates.keyEditView.modelTpmLimit", { defaultValue: "Model TPM Limit" })}
          >
            {({ ref: _ref, ...field }) => (
              <Textarea
                {...field}
                value={(field.value as string | undefined) ?? ""}
                rows={4}
                placeholder='{"gpt-4": 100, "claude-v1": 200}'
                onChange={(event: React.ChangeEvent<HTMLTextAreaElement>) => {
                  field.onChange(event);
                  revalidateField("model_tpm_limit");
                }}
              />
            )}
          </FormField>

          <FormField
            control={form.control}
            name="model_rpm_limit"
            label={t("templates.keyEditView.modelRpmLimit", { defaultValue: "Model RPM Limit" })}
          >
            {({ ref: _ref, ...field }) => (
              <Textarea
                {...field}
                value={(field.value as string | undefined) ?? ""}
                rows={4}
                placeholder='{"gpt-4": 100, "claude-v1": 200}'
                onChange={(event: React.ChangeEvent<HTMLTextAreaElement>) => {
                  field.onChange(event);
                  revalidateField("model_rpm_limit");
                }}
              />
            )}
          </FormField>

          <FormField
            control={form.control}
            name="default_estimated_output_tokens"
            label={labelWithHint(
              t("templates.keyEditView.estimatedOutputTokens", { defaultValue: "Estimated Output Tokens" }),
              estimateTooltip.estimate,
            )}
          >
            {({ ref: _ref, ...field }) => (
              <NumericalInput {...field} value={field.value ?? ""} min={1} step={1} disabled={!canEditEstimates} />
            )}
          </FormField>

          <FormField
            control={form.control}
            name="default_estimated_output_tokens_per_model"
            label={labelWithHint(
              t("templates.keyEditView.estimatedOutputTokensPerModel", {
                defaultValue: "Estimated Output Tokens Per Model",
              }),
              estimateTooltip.perModel,
            )}
          >
            {(field) => (
              <Textarea
                {...field}
                value={(field.value as string | undefined) ?? ""}
                rows={4}
                placeholder='{"gpt-4": 4096}'
                disabled={!canEditEstimates}
              />
            )}
          </FormField>

          <Field>
            <FieldLabel>
              {labelWithHint(
                t("templates.keyEditView.perTagRateLimits", { defaultValue: "Per-Tag Rate Limits" }),
                t("templates.keyEditView.perTagRateLimitsTooltip", {
                  defaultValue:
                    "Scope rate limits to a request tag so each tag (e.g. a cell or group) gets its own RPM counter. Requests without a matching tag fall back to the key-level limit.",
                }),
              )}
            </FieldLabel>
            <TagRateLimitEditor value={tagRateLimits} onChange={setTagRateLimits} />
          </Field>

          <FormField
            control={form.control}
            name="guardrails"
            label={t("templates.keyEditView.guardrails", { defaultValue: "Guardrails" })}
          >
            {({ value, onChange }) =>
              accessToken ? (
                <GuardrailSelector
                  onChange={onChange}
                  value={value as string[] | undefined}
                  accessToken={accessToken}
                  disabled={!canEditGuardrails}
                />
              ) : (
                <div />
              )
            }
          </FormField>

          <FormField
            control={form.control}
            name="disable_global_guardrails"
            label={labelWithHint(
              t("templates.keyEditView.disableGlobalGuardrails", { defaultValue: "Disable Global Guardrails" }),
              t("templates.keyEditView.disableGlobalGuardrailsTooltip", {
                defaultValue:
                  "When enabled, this key will bypass any guardrails configured to run on every request (global guardrails)",
              }),
            )}
          >
            {({ value, onChange, ref: _ref, ...field }) => (
              <Switch {...field} checked={Boolean(value)} onCheckedChange={onChange} disabled={!canEditGuardrails} />
            )}
          </FormField>

          {canViewPolicies && (
            <FormField
              control={form.control}
              name="policies"
              label={labelWithHint(
                t("templates.keyEditView.policies", { defaultValue: "Policies" }),
                t("templates.keyEditView.policiesTooltip", {
                  defaultValue: "Apply policies to this key to control guardrails and other settings",
                }),
              )}
            >
              {({ value, onChange }) =>
                accessToken ? (
                  <PolicySelector
                    onChange={onChange}
                    value={value as string[] | undefined}
                    accessToken={accessToken}
                    disabled={!premiumUser}
                  />
                ) : (
                  <div />
                )
              }
            </FormField>
          )}

          <FormField
            control={form.control}
            name="tags"
            label={t("templates.keyEditView.tags", { defaultValue: "Tags" })}
          >
            {({ value, onChange, id }) => (
              <TagsInput
                id={id}
                value={(value as string[] | undefined) ?? []}
                onValueChange={onChange}
                options={Object.values(tagsList).map((tag) => ({ value: tag.name, label: tag.name }))}
                placeholder={t("templates.keyEditView.selectOrEnterTags", { defaultValue: "Select or enter tags" })}
              />
            )}
          </FormField>

          {canViewPrompts && (
            <FormField
              control={form.control}
              name="prompts"
              label={
                premiumUser
                  ? t("templates.keyEditView.prompts", { defaultValue: "Prompts" })
                  : labelWithHint(
                      t("templates.keyEditView.prompts", { defaultValue: "Prompts" }),
                      t("templates.keyEditView.promptsPremiumTooltip", {
                        defaultValue: "Setting prompts by key is a premium feature",
                      }),
                    )
              }
            >
              {({ value, onChange, id }) => (
                <TagsInput
                  id={id}
                  value={(value as string[] | undefined) ?? []}
                  onValueChange={onChange}
                  options={promptsList.map((name) => ({ value: name, label: name }))}
                  disabled={!premiumUser}
                  placeholder={currentValuePlaceholder(
                    premiumUser,
                    keyData.metadata?.prompts,
                    t("templates.keyEditView.promptsPremiumPlaceholder", {
                      defaultValue: "Premium feature - Upgrade to set prompts by key",
                    }),
                    t("templates.keyEditView.selectOrEnterPrompts", { defaultValue: "Select or enter prompts" }),
                  )}
                />
              )}
            </FormField>
          )}

          <FormField
            control={form.control}
            name="access_group_ids"
            label={labelWithHint(
              t("templates.keyEditView.accessGroups", { defaultValue: "Access Groups" }),
              t("templates.keyEditView.accessGroupsTooltip", {
                defaultValue:
                  "Assign access groups to this key. Access groups control which models, MCP servers, and agents this key can use",
              }),
            )}
          >
            {({ value, onChange }) => (
              <AccessGroupSelector
                value={value as string[] | undefined}
                onChange={onChange}
                placeholder={t("templates.keyEditView.selectAccessGroups", {
                  defaultValue: "Select access groups (optional)",
                })}
              />
            )}
          </FormField>

          <FormField
            control={form.control}
            name="allowed_passthrough_routes"
            label={
              premiumUser
                ? t("templates.keyEditView.allowedPassThroughRoutes", { defaultValue: "Allowed Pass Through Routes" })
                : labelWithHint(
                    t("templates.keyEditView.allowedPassThroughRoutes", {
                      defaultValue: "Allowed Pass Through Routes",
                    }),
                    t("templates.keyEditView.passThroughPremiumTooltip", {
                      defaultValue: "Setting allowed pass through routes by key is a premium feature",
                    }),
                  )
            }
          >
            {({ value, onChange }) => (
              <PassThroughRoutesSelector
                value={value as string[] | undefined}
                onChange={onChange}
                accessToken={accessToken || ""}
                placeholder={currentValuePlaceholder(
                  premiumUser,
                  keyData.metadata?.allowed_passthrough_routes,
                  t("templates.keyEditView.passThroughPremiumPlaceholder", {
                    defaultValue: "Premium feature - Upgrade to set allowed pass through routes by key",
                  }),
                  t("templates.keyEditView.selectOrEnterPassThroughRoutes", {
                    defaultValue: "Select or enter allowed pass through routes",
                  }),
                )}
                disabled={!premiumUser}
              />
            )}
          </FormField>

          <FormField
            control={form.control}
            name="vector_stores"
            label={t("templates.keyEditView.vectorStores", { defaultValue: "Vector Stores" })}
          >
            {({ value, onChange }) => (
              <VectorStoreSelector
                onChange={onChange}
                value={value as string[] | undefined}
                accessToken={accessToken || ""}
                placeholder={t("templates.keyEditView.selectVectorStores", { defaultValue: "Select vector stores" })}
              />
            )}
          </FormField>

          <FormField
            control={form.control}
            name="mcp_servers_and_groups"
            label={t("templates.keyEditView.mcpServers", { defaultValue: "MCP Servers / Access Groups" })}
          >
            {({ value, onChange }) => (
              <MCPServerSelector
                onChange={onChange}
                value={value as McpServersAndGroups | undefined}
                accessToken={accessToken || ""}
                placeholder={t("templates.keyEditView.selectMcpServers", {
                  defaultValue: "Select MCP servers or access groups (optional)",
                })}
                allowNoMcpServers
              />
            )}
          </FormField>

          <div className="mb-6">
            <MCPToolPermissions
              accessToken={accessToken || ""}
              selectedServers={mcpSelection?.servers || []}
              selectedAccessGroups={mcpSelection?.accessGroups || []}
              selectedToolsets={mcpSelection?.toolsets || []}
              toolPermissions={(mcpToolPermissions as Record<string, string[]> | undefined) || {}}
              onChange={(toolPerms) => form.setValue("mcp_tool_permissions", toolPerms)}
            />
          </div>

          <KeyAgentAndSkillFields control={form.control} accessToken={accessToken || ""} />

          <FormField
            control={form.control}
            name="organization_id"
            label={labelWithHint(
              t("templates.keyEditView.organization", { defaultValue: "Organization" }),
              t("templates.keyEditView.organizationTooltip", {
                defaultValue:
                  "The organization this key belongs to. Selecting an organization filters the available teams.",
              }),
            )}
            description={
              hasProject
                ? t("templates.keyEditView.organizationLockedByProject", {
                    defaultValue: "Organization is locked because this key belongs to a project",
                  })
                : undefined
            }
          >
            {({ value, onChange, id }) => (
              <OrganizationDropdown
                id={id}
                value={value}
                organizations={organizations}
                loading={isOrganizationsLoading}
                disabled={userRole !== "Admin" || hasProject}
                onChange={(orgId) => handleOrganizationChange(onChange, orgId)}
              />
            )}
          </FormField>

          <FormField
            control={form.control}
            name="team_id"
            label={t("templates.keyEditView.teamId", { defaultValue: "Team ID" })}
            description={
              hasProject
                ? t("templates.keyEditView.teamLockedByProject", {
                    defaultValue: "Team is locked because this key belongs to a project",
                  })
                : undefined
            }
          >
            {({ value, onChange, id }) => (
              <div className="relative">
                <Select
                  value={(value as string | null) ?? null}
                  onValueChange={(teamId: string | null) => handleTeamChange(onChange, teamId)}
                  disabled={hasProject}
                  items={Object.fromEntries(
                    (visibleTeams ?? []).map((t) => [t.team_id, `${t.team_alias} (${t.team_id})`]),
                  )}
                >
                  <SelectTrigger id={id} className="w-full pr-14">
                    <SelectValue placeholder={t("templates.keyEditView.selectTeam", { defaultValue: "Select team" })} />
                  </SelectTrigger>
                  <SelectContent>
                    {visibleTeams?.map((t) => (
                      <SelectItem key={t.team_id} value={t.team_id}>
                        {`${t.team_alias} (${t.team_id})`}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {value != null && value !== "" && !hasProject && (
                  <button
                    type="button"
                    aria-label={t("templates.keyEditView.clearTeam", { defaultValue: "Clear team" })}
                    data-testid="clear-team-selection"
                    className="absolute right-8 top-1/2 -translate-y-1/2 rounded-sm p-0.5 text-muted-foreground hover:text-foreground"
                    onClick={() => handleTeamChange(onChange, null)}
                  >
                    <X className="size-4" />
                  </button>
                )}
              </div>
            )}
          </FormField>

          {enableProjectsUI && hasProject && (
            <KeyProjectField
              projectId={keyData.project_id}
              canDetach={canDetachProject}
              pending={detachProject}
              disabled={isKeySaving}
              onToggle={() => form.setValue("project_id", detachProject ? keyData.project_id : null)}
            />
          )}

          <Field>
            <FieldLabel>{t("templates.keyEditView.routerSettings", { defaultValue: "Router Settings" })}</FieldLabel>
            <RouterSettingsAccordion
              ref={routerSettingsRef}
              accessToken={accessToken || ""}
              teamId={keyData.team_id}
              value={routerSettingsEditorValue(keyData.router_settings)}
            />
          </Field>

          <FormField
            control={form.control}
            name="logging_settings"
            label={t("templates.keyEditView.loggingSettings", { defaultValue: "Logging Settings" })}
          >
            {({ value, onChange }) => (
              <EditLoggingSettings
                value={(value as unknown[] | undefined) ?? []}
                onChange={onChange}
                disabledCallbacks={disabledCallbacks}
                onDisabledCallbacksChange={handleDisabledCallbacksChange}
              />
            )}
          </FormField>

          <FormField
            control={form.control}
            name="metadata"
            label={t("templates.keyEditView.metadata", { defaultValue: "Metadata" })}
          >
            {(field) => <Textarea {...field} value={(field.value as string | undefined) ?? ""} rows={10} />}
          </FormField>

          <div className="mb-4">
            <FormField control={form.control} name="duration">
              {({ value, onChange, id }) => (
                <KeyLifecycleSettings
                  id={id}
                  value={(value as string | null) ?? ""}
                  onChange={onChange}
                  autoRotationEnabled={autoRotationEnabled}
                  onAutoRotationChange={setAutoRotationEnabled}
                  rotationInterval={rotationInterval}
                  onRotationIntervalChange={setRotationInterval}
                  neverExpire={neverExpire}
                  onNeverExpireChange={setNeverExpire}
                />
              )}
            </FormField>
          </div>
        </FieldGroup>

        <div className="sticky z-chrome bg-background p-4 border-t border-border -bottom-6 -inset-x-6">
          <div className="flex justify-end items-center gap-2">
            <Button type="button" variant="secondary" onClick={onCancel} disabled={isKeySaving}>
              {t("common.cancel", { defaultValue: "Cancel" })}
            </Button>
            <Button type="submit" disabled={isKeySaving} aria-busy={isKeySaving}>
              {isKeySaving && <UiLoadingSpinner className="size-4" />}
              {t("templates.keyEditView.saveChanges", { defaultValue: "Save Changes" })}
            </Button>
          </div>
        </div>
      </form>
    </TooltipProvider>
  );
}
