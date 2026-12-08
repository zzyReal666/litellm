import { z } from "zod";
import i18n from "@/lib/i18n";
import {
  boundedAmountInputField,
  boundedLimitInputField,
  isValidBoundedLimitValue,
  PARALLEL_REQUESTS_BOUNDS,
  rateLimitInputField,
  RPM_BOUNDS,
  TPM_BOUNDS,
  type LimitBounds,
} from "@/lib/forms/rateLimitField";

import { KeyResponse } from "../key_team_helpers/key_list";
import { extractLoggingSettings, formatMetadataForDisplay, stripTagsFromMetadata } from "../key_info_utils";
import { mapInternalToDisplayNames } from "../callback_info_helpers";
import { estimateChecks, estimateFields } from "./estimatedOutputTokens";
import { canonicalBudgetDuration } from "./keyEditFieldNormalizers";

export interface McpServersAndGroups {
  servers: string[];
  accessGroups: string[];
  toolsets: string[];
}

export interface AgentsAndGroups {
  agents: string[];
  accessGroups: string[];
}

export interface KeyEditFormValues {
  key_alias?: string;
  models?: string[];
  allowed_routes?: string;
  max_budget?: number | string | null;
  soft_budget?: number | string | null;
  budget_duration?: string | null;
  tpm_limit?: number | string | null;
  tpm_limit_type?: string | null;
  rpm_limit?: number | string | null;
  rpm_limit_type?: string | null;
  tpd_limit?: number | string | null;
  throttle_on_budget_exceeded?: boolean;
  enable_prompt_caching?: boolean;
  max_parallel_requests?: number | string | null;
  model_tpm_limit?: string;
  model_rpm_limit?: string;
  default_estimated_output_tokens?: number | string | null;
  default_estimated_output_tokens_per_model?: string;
  guardrails?: string[];
  disable_global_guardrails?: boolean;
  policies?: string[];
  tags?: string[];
  prompts?: string[];
  access_group_ids?: string[];
  allowed_passthrough_routes?: string[];
  vector_stores?: string[];
  mcp_servers_and_groups?: McpServersAndGroups;
  mcp_tool_permissions?: Record<string, string[]>;
  agents_and_groups?: AgentsAndGroups;
  skills?: string[];
  organization_id?: string | null;
  team_id?: string | null;
  project_id?: string | null;
  logging_settings?: unknown[];
  metadata?: string;
  duration?: string | null;
  token?: string;
  disabled_callbacks?: string[];
  auto_rotate?: boolean;
  rotation_interval?: string;
}

const readMetadata = (keyData: KeyResponse, key: string): unknown =>
  keyData.metadata != null && typeof keyData.metadata === "object"
    ? (keyData.metadata as Record<string, unknown>)[key]
    : undefined;

const readRateLimitType = (keyData: KeyResponse, key: "tpm_limit_type" | "rpm_limit_type"): string | null => {
  const topLevel = (keyData as unknown as Record<string, unknown>)[key];
  if (typeof topLevel === "string") {
    return topLevel;
  }
  const stored = readMetadata(keyData, key);
  return typeof stored === "string" ? stored : null;
};

const readModelLimit = (keyData: KeyResponse, key: "model_tpm_limit" | "model_rpm_limit"): string | undefined => {
  const asText = (value: unknown): string | undefined => {
    if (typeof value === "string") {
      return value;
    }
    return value != null && typeof value === "object" ? JSON.stringify(value) : undefined;
  };
  return asText((keyData as unknown as Record<string, unknown>)[key]) ?? asText(readMetadata(keyData, key));
};

export const toKeyEditFormValues = (keyData: KeyResponse): KeyEditFormValues => ({
  key_alias: keyData.key_alias,
  models: keyData.models,
  allowed_routes:
    Array.isArray(keyData.allowed_routes) && keyData.allowed_routes.length > 0 ? keyData.allowed_routes.join(", ") : "",
  max_budget: keyData.max_budget,
  soft_budget:
    (keyData.litellm_budget_table as { soft_budget?: number | null } | null | undefined)?.soft_budget ?? null,
  budget_duration: canonicalBudgetDuration(keyData.budget_duration),
  tpm_limit: keyData.tpm_limit,
  tpm_limit_type: readRateLimitType(keyData, "tpm_limit_type"),
  rpm_limit: keyData.rpm_limit,
  rpm_limit_type: readRateLimitType(keyData, "rpm_limit_type"),
  tpd_limit: keyData.tpd_limit,
  throttle_on_budget_exceeded: Boolean(readMetadata(keyData, "throttle_on_budget_exceeded")),
  enable_prompt_caching: Boolean(readMetadata(keyData, "enable_prompt_caching")),
  max_parallel_requests: keyData.max_parallel_requests,
  model_tpm_limit: readModelLimit(keyData, "model_tpm_limit"),
  model_rpm_limit: readModelLimit(keyData, "model_rpm_limit"),
  ...(estimateFields(keyData.metadata as Record<string, unknown> | null | undefined) as {
    default_estimated_output_tokens?: number | string | null;
    default_estimated_output_tokens_per_model?: string;
  }),
  guardrails: readMetadata(keyData, "guardrails") as string[] | undefined,
  disable_global_guardrails: Boolean(readMetadata(keyData, "disable_global_guardrails")),
  policies: (keyData as { policies?: string[] }).policies,
  tags: readMetadata(keyData, "tags") as string[] | undefined,
  prompts: readMetadata(keyData, "prompts") as string[] | undefined,
  access_group_ids: keyData.access_group_ids || [],
  allowed_passthrough_routes: (keyData as { allowed_passthrough_routes?: string[] }).allowed_passthrough_routes,
  vector_stores: keyData.object_permission?.vector_stores || [],
  mcp_servers_and_groups: {
    servers: keyData.object_permission?.mcp_servers || [],
    accessGroups: keyData.object_permission?.mcp_access_groups || [],
    toolsets: keyData.object_permission?.mcp_toolsets || [],
  },
  mcp_tool_permissions: keyData.object_permission?.mcp_tool_permissions || {},
  agents_and_groups: {
    agents: keyData.object_permission?.agents || [],
    accessGroups: keyData.object_permission?.agent_access_groups || [],
  },
  skills: keyData.object_permission?.skills || [],
  organization_id: keyData.organization_id,
  team_id: keyData.team_id,
  project_id: keyData.project_id,
  logging_settings: extractLoggingSettings(keyData.metadata),
  metadata: formatMetadataForDisplay(stripTagsFromMetadata(keyData.metadata)),
  duration: (keyData as { duration?: string }).duration ?? "",
  token: keyData.token || keyData.token_id,
  disabled_callbacks: Array.isArray(readMetadata(keyData, "litellm_disabled_callbacks"))
    ? mapInternalToDisplayNames(readMetadata(keyData, "litellm_disabled_callbacks") as string[])
    : [],
  auto_rotate: keyData.auto_rotate || false,
  rotation_interval: keyData.rotation_interval,
});

const isNonBlankModelLimit = (value: unknown, bounds: LimitBounds): boolean =>
  value !== null && value !== undefined && String(value).trim() !== "" && isValidBoundedLimitValue(value, bounds);

const modelLimitError = (raw: string | undefined, bounds: LimitBounds): string | undefined => {
  const text = raw?.trim() ?? "";
  if (text === "") {
    return undefined;
  }
  const invalidJsonMessage = i18n.t("templates.keyEditView.invalidJsonObject", {
    defaultValue: 'Enter a valid JSON object, for example {"gpt-4": 1000}',
  });
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return invalidJsonMessage;
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    return invalidJsonMessage;
  }
  const values = Object.values(parsed);
  if (values.every((value) => isNonBlankModelLimit(value, bounds))) {
    return undefined;
  }
  return i18n.t(bounds.messageKey, { defaultValue: bounds.defaultMessage, max: bounds.max });
};

const modelLimitField = (bounds: LimitBounds) =>
  z
    .custom<string | undefined>()
    .optional()
    .superRefine((raw, ctx) => {
      const message = modelLimitError(raw, bounds);
      if (message !== undefined) {
        ctx.addIssue({ code: "custom", message });
      }
    });

export const keyEditFormSchema = z.object({
  key_alias: z.custom<string | undefined>().optional(),
  models: z.custom<string[] | undefined>().optional(),
  allowed_routes: z.custom<string | undefined>().optional(),
  max_budget: boundedAmountInputField(i18n),
  soft_budget: boundedAmountInputField(i18n),
  budget_duration: z.custom<string | null | undefined>().optional(),
  tpm_limit: boundedLimitInputField(i18n, TPM_BOUNDS),
  tpm_limit_type: z.custom<string | null | undefined>().optional(),
  rpm_limit: boundedLimitInputField(i18n, RPM_BOUNDS),
  rpm_limit_type: z.custom<string | null | undefined>().optional(),
  tpd_limit: rateLimitInputField(i18n),
  throttle_on_budget_exceeded: z.custom<boolean | undefined>().optional(),
  enable_prompt_caching: z.custom<boolean | undefined>().optional(),
  max_parallel_requests: boundedLimitInputField(i18n, PARALLEL_REQUESTS_BOUNDS),
  model_tpm_limit: modelLimitField(TPM_BOUNDS),
  model_rpm_limit: modelLimitField(RPM_BOUNDS),
  default_estimated_output_tokens: z
    .custom<number | string | null | undefined>()
    .refine(estimateChecks.positive.isValid, estimateChecks.positive.message)
    .optional(),
  default_estimated_output_tokens_per_model: z
    .custom<string | undefined>()
    .refine(estimateChecks.perModel.isValid, estimateChecks.perModel.message)
    .optional(),
  guardrails: z.custom<string[] | undefined>().optional(),
  disable_global_guardrails: z.custom<boolean | undefined>().optional(),
  policies: z.custom<string[] | undefined>().optional(),
  tags: z.custom<string[] | undefined>().optional(),
  prompts: z.custom<string[] | undefined>().optional(),
  access_group_ids: z.custom<string[] | undefined>().optional(),
  allowed_passthrough_routes: z.custom<string[] | undefined>().optional(),
  vector_stores: z.custom<string[] | undefined>().optional(),
  mcp_servers_and_groups: z.custom<McpServersAndGroups | undefined>().optional(),
  mcp_tool_permissions: z.custom<Record<string, string[]> | undefined>().optional(),
  agents_and_groups: z.custom<AgentsAndGroups | undefined>().optional(),
  skills: z.custom<string[] | undefined>().optional(),
  organization_id: z.custom<string | null | undefined>().optional(),
  team_id: z.custom<string | null | undefined>().optional(),
  project_id: z.string().nullable().optional(),
  logging_settings: z.custom<unknown[] | undefined>().optional(),
  metadata: z.custom<string | undefined>().optional(),
  duration: z.custom<string | null | undefined>().optional(),
  token: z.custom<string | undefined>().optional(),
  disabled_callbacks: z.custom<string[] | undefined>().optional(),
  auto_rotate: z.custom<boolean | undefined>().optional(),
  rotation_interval: z.custom<string | undefined>().optional(),
});

export interface MountedFieldGates {
  canViewPolicies: boolean;
  canViewPrompts: boolean;
}

export const toSubmittedValues = (
  values: KeyEditFormValues,
  { canViewPolicies, canViewPrompts }: MountedFieldGates,
): Record<string, unknown> => ({
  key_alias: values.key_alias,
  models: values.models,
  allowed_routes: values.allowed_routes,
  max_budget: values.max_budget,
  soft_budget: values.soft_budget,
  budget_duration: values.budget_duration,
  tpm_limit: values.tpm_limit,
  tpm_limit_type: values.tpm_limit_type,
  rpm_limit: values.rpm_limit,
  rpm_limit_type: values.rpm_limit_type,
  tpd_limit: values.tpd_limit,
  throttle_on_budget_exceeded: values.throttle_on_budget_exceeded,
  enable_prompt_caching: values.enable_prompt_caching,
  max_parallel_requests: values.max_parallel_requests,
  model_tpm_limit: values.model_tpm_limit,
  model_rpm_limit: values.model_rpm_limit,
  default_estimated_output_tokens: values.default_estimated_output_tokens,
  default_estimated_output_tokens_per_model: values.default_estimated_output_tokens_per_model,
  guardrails: values.guardrails,
  disable_global_guardrails: values.disable_global_guardrails,
  ...(canViewPolicies ? { policies: values.policies } : {}),
  tags: values.tags,
  ...(canViewPrompts ? { prompts: values.prompts } : {}),
  access_group_ids: values.access_group_ids,
  allowed_passthrough_routes: values.allowed_passthrough_routes,
  vector_stores: values.vector_stores,
  mcp_servers_and_groups: values.mcp_servers_and_groups,
  mcp_tool_permissions: values.mcp_tool_permissions,
  agents_and_groups: values.agents_and_groups,
  skills: values.skills,
  organization_id: values.organization_id,
  team_id: values.team_id,
  logging_settings: values.logging_settings,
  metadata: values.metadata,
  duration: values.duration,
  token: values.token,
  disabled_callbacks: values.disabled_callbacks,
  auto_rotate: values.auto_rotate,
  rotation_interval: values.rotation_interval,
});
