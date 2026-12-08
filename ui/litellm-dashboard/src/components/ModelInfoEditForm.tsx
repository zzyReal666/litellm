"use client";
import { HIDE_MODEL_TEAM_FIELD } from "@/lib/hiddenProductEntries";

import i18n from "@/lib/i18n";
import {
  MAX_AMOUNT_DECIMALS,
  MAX_LIMIT_DIGITS,
  RETRIES_BOUNDS,
  RPM_BOUNDS,
  TPM_BOUNDS,
  boundedLimitValidator,
  isValidAmountValue,
  isValidRateLimitValue,
  type LimitBounds,
} from "@/lib/forms/rateLimitField";
import { useTranslation } from "react-i18next";
import { zodResolver } from "@hookform/resolvers/zod";
import { CircleHelp } from "lucide-react";
import type { Dayjs } from "dayjs";
import * as React from "react";
import { useForm, type Resolver } from "react-hook-form";
import { z } from "zod";

import { TagsInput } from "@/app/(dashboard)/guardrails/_components/content_filter/TagsInput";
import { withRequirement } from "./add_model/FieldRequirements";
import { FormField } from "@/components/shared/form/FormField";
import { UtcDateTimeInput } from "@/components/shared/form/UtcDateTimeInput";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SearchSelect } from "@/components/shared/SearchSelect";
import { credentialOptions } from "@/components/shared/credentialOptions";
import { AttachedCredential, CredentialNameHint } from "@/components/shared/CredentialIdentity";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { UiLoadingSpinner } from "@/components/ui/ui-loading-spinner";

import CacheControlInjectionPoints, {
  CACHE_CONTROL_LABEL,
  CACHE_CONTROL_TOOLTIP,
  type CacheControlInjectionPoint,
} from "./add_model/cache_control_settings";
import type { Team } from "./key_team_helpers/key_list";
import type { CredentialItem } from "./networking";
import NumericalInput from "./shared/numerical_input";
import type { Tag } from "./tag_management/types";
import VectorStoreSelector from "./vector_store_management/VectorStoreSelector";
import { formatPtuUtcDisplay, utcIsoToPickerValue } from "../utils/ptuDatetime";
import { isMaskedSecret } from "../utils/maskedSecretUtils";

import {
  MAX_COST_PER_PTU_PER_HOUR,
  MAX_PTU_COUNT,
  PTU_COUNT_FIELD,
  PTU_END_FIELD,
  PTU_RATE_FIELD,
  PTU_START_FIELD,
  isFilledPtuValue,
  isNonNegativePtuRate,
  isPositiveWholePtuCount,
  ptuWindowIsOrdered,
} from "../utils/ptuValidation";

interface PtuEditField {
  name: string;
  label: string;
  input: "number" | "datetime";
  placeholder?: string;
  isCount?: boolean;
}

const ptuFieldLabel = (key: string, fallback: string): string => i18n.t(key, { defaultValue: fallback });

const PTU_EDIT_FIELDS: PtuEditField[] = [
  {
    name: PTU_COUNT_FIELD,
    label: ptuFieldLabel("modelInfoEditForm.fieldPtuCount", "PTU Count"),
    input: "number",
    placeholder: ptuFieldLabel("modelInfoEditForm.placeholderPtuCount", "e.g. 15"),
    isCount: true,
  },
  {
    name: PTU_RATE_FIELD,
    label: ptuFieldLabel("modelInfoEditForm.fieldPtuRate", "Cost per PTU / Hour (CNY)"),
    input: "number",
    placeholder: ptuFieldLabel("modelInfoEditForm.placeholderPtuRate", "e.g. 2.00"),
  },
  {
    name: PTU_START_FIELD,
    label: ptuFieldLabel("modelInfoEditForm.fieldPtuStart", "PTU Effective From (UTC)"),
    input: "datetime",
  },
  {
    name: PTU_END_FIELD,
    label: ptuFieldLabel("modelInfoEditForm.fieldPtuEnd", "PTU Effective To (UTC)"),
    input: "datetime",
  },
];

export type TouchedPricingField = "input_cost" | "output_cost" | "cache_read_cost" | "cache_write_cost";

const MAX_TIMEOUT_SECONDS = 86_400;
const MAX_TIMEOUT_DIGITS = String(MAX_TIMEOUT_SECONDS).length;

const isBlank = (value: unknown): boolean => value === null || value === undefined || String(value).trim() === "";

interface BoundedLimitField {
  readonly name: ModelEditFieldName;
  readonly bounds: LimitBounds;
}

const RATE_LIMIT_FIELDS: readonly BoundedLimitField[] = [
  { name: "tpm", bounds: TPM_BOUNDS },
  { name: "rpm", bounds: RPM_BOUNDS },
  { name: "max_retries", bounds: RETRIES_BOUNDS },
];

const boundedLimitInputLimits = (bounds: LimitBounds): { readonly maxLength: number; readonly max: number } => ({
  maxLength: bounds.maxDigits,
  max: bounds.max,
});

const TIMEOUT_INPUT_LIMITS = { maxLength: MAX_TIMEOUT_DIGITS, max: MAX_TIMEOUT_SECONDS } as const;

const TIMEOUT_FIELDS: readonly ModelEditFieldName[] = ["timeout", "stream_timeout"];

const PRICING_FIELDS: readonly TouchedPricingField[] = [
  "input_cost",
  "output_cost",
  "cache_read_cost",
  "cache_write_cost",
] as const;

const COST_SOURCES: Record<TouchedPricingField, { param: string; info: string }> = {
  input_cost: { param: "input_cost_per_token", info: "input_cost_per_token" },
  output_cost: { param: "output_cost_per_token", info: "output_cost_per_token" },
  cache_read_cost: { param: "cache_read_input_token_cost", info: "cache_read_input_token_cost" },
  cache_write_cost: { param: "cache_creation_input_token_cost", info: "cache_creation_input_token_cost" },
};

export interface ModelEditFormValues {
  model_name?: string;
  litellm_model_name?: string;
  api_base?: string;
  custom_llm_provider?: string;
  organization?: string;
  tpm?: string | number | null;
  rpm?: string | number | null;
  max_retries?: string | number | null;
  timeout?: string | number | null;
  stream_timeout?: string | number | null;
  input_cost?: string | number | null;
  output_cost?: string | number | null;
  cache_read_cost?: string | number | null;
  cache_write_cost?: string | number | null;
  ptu_count?: string | number | null;
  cost_per_ptu_per_hour?: string | number | null;
  ptu_effective_from?: Dayjs | null;
  ptu_effective_to?: Dayjs | null;
  cache_control?: boolean;
  cache_control_injection_points?: CacheControlInjectionPoint[];
  model_access_group?: string[];
  guardrails?: string[];
  vector_store_ids?: string[];
  tags?: string[];
  health_check_model?: string | null;
  litellm_credential_name?: string | null;
  litellm_extra_params?: string;
  model_info?: string;
  team_id?: string;
}

type ModelEditFieldName = keyof ModelEditFormValues;

const scalar = z.union([z.string(), z.number(), z.null()]).optional();
const textish = z.string().optional();

const modelEditShape = {
  model_name: textish,
  litellm_model_name: textish,
  api_base: textish,
  custom_llm_provider: textish,
  organization: textish,
  tpm: scalar,
  rpm: scalar,
  max_retries: scalar,
  timeout: scalar,
  stream_timeout: scalar,
  input_cost: scalar,
  output_cost: scalar,
  cache_read_cost: scalar,
  cache_write_cost: scalar,
  ptu_count: scalar,
  cost_per_ptu_per_hour: scalar,
  ptu_effective_from: z.custom<Dayjs | null>().nullish(),
  ptu_effective_to: z.custom<Dayjs | null>().nullish(),
  cache_control: z.boolean().optional(),
  cache_control_injection_points: z.array(z.custom<CacheControlInjectionPoint>()).optional(),
  model_access_group: z.array(z.string()).optional(),
  guardrails: z.array(z.string()).optional(),
  vector_store_ids: z.array(z.string()).optional(),
  tags: z.array(z.string()).optional(),
  health_check_model: z.string().nullish(),
  litellm_credential_name: z.string().nullish(),
  litellm_extra_params: textish,
  model_info: textish,
  team_id: textish,
};

const isJson = (value: string): boolean => {
  try {
    JSON.parse(value);
    return true;
  } catch {
    return false;
  }
};

const buildSchema = (ptuEnabled: boolean, isFieldTouched: (field: TouchedPricingField) => boolean) =>
  z.object(modelEditShape).superRefine((values, ctx) => {
    const reject = (path: ModelEditFieldName, message: string) =>
      ctx.addIssue({ code: "custom", path: [path], message });

    if (!values.model_name?.trim()) {
      reject("model_name", i18n.t("modelInfoEditForm.modelNameRequired", { defaultValue: "Model name is required" }));
    }
    if (!values.litellm_model_name?.trim()) {
      reject(
        "litellm_model_name",
        i18n.t("modelInfoEditForm.litellmModelNameRequired", { defaultValue: "LiteLLM model name is required" }),
      );
    }
    if (values.litellm_extra_params && !isJson(values.litellm_extra_params)) {
      reject(
        "litellm_extra_params",
        i18n.t("modelInfoEditForm.invalidJson", { defaultValue: "Please enter valid JSON" }),
      );
    }

    for (const { name, bounds } of RATE_LIMIT_FIELDS) {
      const message = boundedLimitValidator(i18n, bounds)(values[name]);
      if (message !== true) {
        reject(name, message);
      }
    }

    const timeoutMessage = i18n.t("modelInfoEditForm.timeoutRange", {
      defaultValue: "Enter whole seconds from 0 to {{max}}, or leave empty for the default",
      max: MAX_TIMEOUT_SECONDS,
    });
    for (const field of TIMEOUT_FIELDS) {
      const value = values[field];
      if (isBlank(value)) {
        continue;
      }
      const numeric = Number(value);
      if (!isValidRateLimitValue(value) || numeric > MAX_TIMEOUT_SECONDS) {
        reject(field, timeoutMessage);
      }
    }

    const amountMessage = i18n.t("validation.amountRange", {
      defaultValue: "Enter an amount from 0 to 1000000000 with at most six decimals, or leave empty for unlimited",
    });
    for (const field of PRICING_FIELDS) {
      if (!isValidAmountValue(values[field])) {
        reject(field, amountMessage);
      }
    }

    // antd validates only mounted fields, and the PTU block does not render when the flag is off.
    if (!ptuEnabled) {
      return;
    }

    if (!isPositiveWholePtuCount(values.ptu_count)) {
      reject(
        "ptu_count",
        i18n.t("modelInfoEditForm.ptuCountRange", {
          defaultValue: "PTU Count must be a whole number between 1 and {{max}}",
          max: MAX_PTU_COUNT.toLocaleString(),
        }),
      );
    }
    if (!isNonNegativePtuRate(values.cost_per_ptu_per_hour)) {
      reject(
        "cost_per_ptu_per_hour",
        i18n.t("modelInfoEditForm.ptuRateRange", {
          defaultValue: "Cost per PTU / Hour must be between 0 and {{max}}",
          max: MAX_COST_PER_PTU_PER_HOUR.toLocaleString(),
        }),
      );
    }
    if (isFilledPtuValue(values.ptu_count) !== isFilledPtuValue(values.cost_per_ptu_per_hour)) {
      const message = i18n.t("modelInfoEditForm.ptuFieldsTogether", {
        defaultValue: "PTU Count and Cost per PTU / Hour must be set together",
      });
      reject("ptu_count", message);
      reject("cost_per_ptu_per_hour", message);
    }
    if (isFilledPtuValue(values.ptu_count) && !isFilledPtuValue(values.ptu_effective_from)) {
      reject(
        "ptu_effective_from",
        i18n.t("modelInfoEditForm.ptuStartRequired", {
          defaultValue: "PTU Effective From is required when PTU Count is set",
        }),
      );
    }
    if (!ptuWindowIsOrdered(values.ptu_effective_from, values.ptu_effective_to)) {
      const message = i18n.t("modelInfoEditForm.ptuWindowOrder", {
        defaultValue: "PTU Effective To must be after PTU Effective From",
      });
      reject("ptu_effective_from", message);
      reject("ptu_effective_to", message);
    }

    for (const field of PRICING_FIELDS) {
      const value = values[field];
      if (
        isFieldTouched(field) &&
        isFilledPtuValue(values.ptu_count) &&
        isFilledPtuValue(value) &&
        Number(value) !== 0
      ) {
        reject(
          field,
          i18n.t("modelInfoEditForm.ptuCostMustBeZero", {
            defaultValue: "A PTU deployment bills by reserved capacity, so this cost must be 0 or blank",
          }),
        );
      }
    }
  });

const perMillionTokens = (...rates: (number | null | undefined)[]): number | null => {
  const rate = rates.find((candidate) => candidate != null);
  return rate == null ? null : rate * 1_000_000;
};

export const toModelEditFormValues = (localModelData: any, isWildcardModel: boolean): ModelEditFormValues => ({
  model_name: localModelData.model_name,
  litellm_model_name: localModelData.litellm_model_name ?? localModelData.litellm_params?.model,
  api_base: localModelData.litellm_params.api_base,
  custom_llm_provider: localModelData.litellm_params.custom_llm_provider,
  organization: localModelData.litellm_params.organization,
  tpm: localModelData.litellm_params.tpm,
  rpm: localModelData.litellm_params.rpm,
  max_retries: localModelData.litellm_params.max_retries,
  timeout: localModelData.litellm_params.timeout,
  stream_timeout: localModelData.litellm_params.stream_timeout,
  input_cost: perMillionTokens(
    localModelData.litellm_params.input_cost_per_token,
    localModelData.model_info?.input_cost_per_token,
  ),
  output_cost: perMillionTokens(
    localModelData.litellm_params?.output_cost_per_token,
    localModelData.model_info?.output_cost_per_token,
  ),
  ptu_count: localModelData.model_info?.ptu_count ?? null,
  cost_per_ptu_per_hour: localModelData.model_info?.cost_per_ptu_per_hour ?? null,
  ptu_effective_from: utcIsoToPickerValue(localModelData.model_info?.ptu_effective_from),
  ptu_effective_to: utcIsoToPickerValue(localModelData.model_info?.ptu_effective_to),
  cache_read_cost: perMillionTokens(
    localModelData.litellm_params?.cache_read_input_token_cost,
    localModelData.model_info?.cache_read_input_token_cost,
  ),
  cache_write_cost: perMillionTokens(
    localModelData.litellm_params?.cache_creation_input_token_cost,
    localModelData.model_info?.cache_creation_input_token_cost,
  ),
  cache_control: localModelData.litellm_params?.cache_control_injection_points ? true : false,
  cache_control_injection_points: localModelData.litellm_params?.cache_control_injection_points || [],
  model_access_group: Array.isArray(localModelData.model_info?.access_groups)
    ? localModelData.model_info.access_groups
    : [],
  guardrails: Array.isArray(localModelData.litellm_params?.guardrails) ? localModelData.litellm_params.guardrails : [],
  vector_store_ids:
    Array.isArray(localModelData.litellm_params?.vector_store_ids) &&
    localModelData.litellm_params.vector_store_ids.length > 0
      ? localModelData.litellm_params.vector_store_ids
      : undefined,
  tags: Array.isArray(localModelData.litellm_params?.tags) ? localModelData.litellm_params.tags : [],
  // antd never mounted this field for a non-wildcard model, so the key must be absent, not null.
  ...(isWildcardModel ? { health_check_model: localModelData.model_info?.health_check_model } : {}),
  litellm_credential_name: localModelData.litellm_params?.litellm_credential_name ?? null,
  litellm_extra_params: JSON.stringify(
    Object.fromEntries(
      Object.entries(localModelData.litellm_params || {}).filter(
        ([key, value]) => key !== "litellm_credential_name" && !isMaskedSecret(value),
      ),
    ),
    null,
    2,
  ),
  team_id: localModelData.model_info?.team_id ?? undefined,
});

const displayCost = (localModelData: any, field: TouchedPricingField): string => {
  const { param, info } = COST_SOURCES[field];
  const rate = localModelData?.litellm_params?.[param] ?? localModelData?.model_info?.[info];
  return rate != null
    ? (Number(rate) * 1_000_000).toFixed(4)
    : i18n.t("modelInfoView.notSet", { defaultValue: "Not Set" });
};

interface ModelInfoEditFormProps {
  localModelData: any;
  modelData: { model_info: { team_id?: string | null } };
  teamAlias: string | null;
  accessToken: string | null;
  isEditing: boolean;
  isSaving: boolean;
  isWildcardModel: boolean;
  ptuCostAttributionEnabled: boolean;
  showCacheControl: boolean;
  setShowCacheControl: (checked: boolean) => void;
  onCancel: () => void;
  onSubmit: (values: ModelEditFormValues, isFieldTouched: (field: TouchedPricingField) => boolean) => Promise<void>;
  modelAccessGroups: string[] | null;
  guardrailsList: string[];
  tagsList: Record<string, Tag>;
  credentialsList: CredentialItem[];
  healthCheckModelOptions: { value: string; label: string }[];
  teams: Team[] | null;
}

const Display: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="mt-1 rounded-sm bg-muted p-2">{children}</div>
);

const FIELD_LABEL_CLASS = "text-sm font-medium text-foreground";
const NO_TEAM_VALUE = "__no_team__";
const REQUIRED_EDIT_FIELDS: ReadonlySet<ModelEditFieldName> = new Set(["model_name", "litellm_model_name"]);

const FieldLabel: React.FC<{ htmlFor?: string; children: React.ReactNode }> = ({ htmlFor, children }) =>
  htmlFor === undefined ? (
    <p className={FIELD_LABEL_CLASS}>{children}</p>
  ) : (
    <label htmlFor={htmlFor} className={FIELD_LABEL_CLASS}>
      {children}
    </label>
  );

const Hint: React.FC<{ text: string }> = ({ text }) => (
  <Tooltip>
    <TooltipTrigger
      render={<CircleHelp className="ml-1 inline size-3.5 shrink-0 cursor-help text-muted-foreground" />}
    />
    <TooltipContent className="max-w-xs">{text}</TooltipContent>
  </Tooltip>
);

const DocsHint: React.FC<{ text: string }> = ({ text }) => <Hint text={text} />;

const ChipList: React.FC<{ values: unknown; emptyLabel: string }> = ({ values, emptyLabel }) => {
  const { t } = useTranslation();
  if (!values) {
    return <>{t("modelInfoView.notSet", { defaultValue: "Not Set" })}</>;
  }
  if (!Array.isArray(values)) {
    return <>{String(values)}</>;
  }
  if (values.length === 0) {
    return <>{emptyLabel}</>;
  }
  return (
    <div className="flex flex-wrap gap-1">
      {values.map((entry: string, index: number) => (
        <Badge key={index} variant="secondary">
          {entry}
        </Badge>
      ))}
    </div>
  );
};

const ModelInfoEditForm: React.FC<ModelInfoEditFormProps> = ({
  localModelData,
  modelData,
  teamAlias,
  accessToken,
  isEditing,
  isSaving,
  isWildcardModel,
  ptuCostAttributionEnabled,
  showCacheControl,
  setShowCacheControl,
  onCancel,
  onSubmit,
  modelAccessGroups,
  guardrailsList,
  tagsList,
  credentialsList,
  healthCheckModelOptions,
  teams,
}) => {
  // Neither RHF's blur-based touchedFields nor its resettable dirtyFields matches antd's touched-on-change.
  const touchedRef = React.useRef<ReadonlySet<string>>(new Set<string>());
  const isFieldTouched = React.useCallback((field: TouchedPricingField) => touchedRef.current.has(field), []);
  const markTouched = (field: string) => {
    touchedRef.current = new Set([...touchedRef.current, field]);
  };

  // react-hook-form refreshes control._options every render, so this rebuild is what the next submit runs.
  const resolver: Resolver<ModelEditFormValues> = (values, context, options) =>
    zodResolver(buildSchema(ptuCostAttributionEnabled, isFieldTouched))(values, context, options);

  const form = useForm<ModelEditFormValues>({
    resolver,
    mode: "onBlur",
    reValidateMode: "onChange",
    defaultValues: toModelEditFormValues(localModelData, isWildcardModel),
  });

  const submit = (event: React.FormEvent<HTMLFormElement>) =>
    form.handleSubmit(
      async (values) => {
        await onSubmit(values, isFieldTouched);
      },
      (errors) => {
        const firstInvalid = Object.keys(errors)[0];
        if (firstInvalid !== undefined) {
          form.setFocus(firstInvalid as ModelEditFieldName);
        }
      },
    )(event);

  const cancel = () => {
    form.reset(toModelEditFormValues(localModelData, isWildcardModel));
    touchedRef.current = new Set<string>();
    onCancel();
  };

  // Triggering validation synchronously reads the pre-edit value, so defer it
  // until react-hook-form has committed the change.
  const revalidateField = (name: ModelEditFieldName) => {
    window.setTimeout(() => {
      void form.trigger(name);
    }, 0);
  };

  const textField = (name: ModelEditFieldName, label: React.ReactNode, placeholder: string, stored: unknown) => {
    const required = REQUIRED_EDIT_FIELDS.has(name);
    return (
      <div>
        <FieldLabel>{required ? withRequirement(label, true) : label}</FieldLabel>
        {isEditing ? (
          <FormField control={form.control} name={name} rules={required ? { required: true } : undefined}>
            {({ value, ...control }) => (
              <Input
                {...control}
                aria-required={required ? "true" : undefined}
                value={(value as string) ?? ""}
                placeholder={placeholder}
              />
            )}
          </FormField>
        ) : (
          <Display>{(stored as string) || i18n.t("modelInfoView.notSet", { defaultValue: "Not Set" })}</Display>
        )}
      </div>
    );
  };

  const numberField = (
    name: ModelEditFieldName,
    field: { readonly label: React.ReactNode; readonly placeholder: string },
    stored: unknown,
    limits: { readonly maxLength: number; readonly max: number },
  ) => {
    const required = REQUIRED_EDIT_FIELDS.has(name);
    return (
      <div>
        <FieldLabel>{field.label}</FieldLabel>
        {isEditing ? (
          <FormField control={form.control} name={name}>
            {({ value, onChange, ...control }) => (
              <NumericalInput
                {...control}
                aria-required={required ? "true" : undefined}
                value={value ?? ""}
                placeholder={field.placeholder}
                min={0}
                max={limits.max}
                maxLength={limits.maxLength}
                onChange={(event: React.ChangeEvent<HTMLInputElement>) => {
                  onChange(event);
                  revalidateField(name);
                }}
              />
            )}
          </FormField>
        ) : (
          <Display>{(stored as string) || i18n.t("modelInfoView.notSet", { defaultValue: "Not Set" })}</Display>
        )}
      </div>
    );
  };

  const pricingField = (name: TouchedPricingField, label: string, placeholder: string, description?: string) =>
    isEditing ? (
      <FormField control={form.control} name={name} label={withRequirement(label, false)} description={description}>
        {({ value, onChange, ...control }) => {
          const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
            markTouched(name);
            onChange(event);
            revalidateField(name);
          };
          return (
            <NumericalInput
              {...control}
              value={value ?? ""}
              placeholder={placeholder}
              maxLength={MAX_LIMIT_DIGITS}
              maxDecimals={MAX_AMOUNT_DECIMALS}
              onChange={handleChange}
            />
          );
        }}
      </FormField>
    ) : (
      <div>
        <FieldLabel>{withRequirement(label, false)}</FieldLabel>
        <Display>{displayCost(localModelData, name)}</Display>
      </div>
    );

  const tagsField = (
    name: "model_access_group" | "guardrails" | "tags",
    options: { value: string; label: string }[],
    placeholder: string,
  ) => (
    <FormField control={form.control} name={name}>
      {({ id, value, onChange }) => (
        <TagsInput
          id={id}
          value={(value as string[]) ?? []}
          onValueChange={onChange}
          options={options}
          placeholder={placeholder}
          tokenSeparators={[","]}
        />
      )}
    </FormField>
  );

  return (
    <TooltipProvider>
      <form onSubmit={submit}>
        <div className="space-y-4">
          <div className="space-y-4">
            {textField(
              "model_name",
              i18n.t("modelInfoView.fieldModelName", { defaultValue: "Model Name" }),
              i18n.t("modelInfoView.placeholderModelName", { defaultValue: "Enter model name" }),
              localModelData.model_name,
            )}
            {textField(
              "litellm_model_name",
              i18n.t("modelInfoView.fieldLitellmModelName", { defaultValue: "网关模型名称" }),
              i18n.t("modelInfoView.placeholderLitellmModelName", { defaultValue: "Enter 网关模型名称" }),
              localModelData.litellm_model_name,
            )}

            {pricingField(
              "input_cost",
              i18n.t("modelInfoView.fieldInputCost", { defaultValue: "Input Cost (per 1M tokens)" }),
              i18n.t("modelInfoView.placeholderInputCost", { defaultValue: "Enter input cost" }),
            )}
            {pricingField(
              "output_cost",
              i18n.t("modelInfoView.fieldOutputCost", { defaultValue: "Output Cost (per 1M tokens)" }),
              i18n.t("modelInfoView.placeholderOutputCost", { defaultValue: "Enter output cost" }),
            )}

            {ptuCostAttributionEnabled &&
              PTU_EDIT_FIELDS.map((ptuField) => (
                <div key={ptuField.name}>
                  <FieldLabel htmlFor={ptuField.name}>{ptuField.label}</FieldLabel>
                  {isEditing ? (
                    <FormField control={form.control} name={ptuField.name as ModelEditFieldName}>
                      {({ value, onChange, ...control }) =>
                        ptuField.input === "number" ? (
                          <NumericalInput
                            {...control}
                            id={ptuField.name}
                            onChange={(event: React.ChangeEvent<HTMLInputElement>) => {
                              onChange(event);
                              revalidateField(ptuField.name as ModelEditFieldName);
                            }}
                            value={value ?? ""}
                            placeholder={ptuField.placeholder}
                            step={ptuField.isCount ? 1 : undefined}
                            min={ptuField.isCount ? 1 : 0}
                            maxLength={MAX_LIMIT_DIGITS}
                            maxDecimals={ptuField.isCount ? undefined : MAX_AMOUNT_DECIMALS}
                          />
                        ) : (
                          <UtcDateTimeInput
                            {...control}
                            id={ptuField.name}
                            value={value as Dayjs | null}
                            onChange={onChange}
                          />
                        )
                      }
                    </FormField>
                  ) : (
                    <Display>
                      {(ptuField.input === "datetime"
                        ? formatPtuUtcDisplay(localModelData?.model_info?.[ptuField.name])
                        : localModelData?.model_info?.[ptuField.name]) ??
                        i18n.t("modelInfoView.notSet", { defaultValue: "Not Set" })}
                    </Display>
                  )}
                </div>
              ))}

            {pricingField(
              "cache_read_cost",
              i18n.t("modelInfoView.fieldCacheReadCost", { defaultValue: "Cache Read Cost (per 1M tokens)" }),
              i18n.t("modelInfoView.placeholderCacheReadCost", { defaultValue: "Defaults to Input Cost if blank" }),
              i18n.t("modelInfoView.tooltipCacheReadCost", {
                defaultValue: "If left blank on save, defaults to Input Cost.",
              }),
            )}
            {pricingField(
              "cache_write_cost",
              i18n.t("modelInfoView.fieldCacheWriteCost", { defaultValue: "Cache Write Cost (per 1M tokens)" }),
              i18n.t("modelInfoView.placeholderCacheReadCost", { defaultValue: "Defaults to Input Cost if blank" }),
              i18n.t("modelInfoView.tooltipCacheWriteCost", {
                defaultValue:
                  "If left blank on save, defaults to Input Cost (backend falls back to input_cost_per_token).",
              }),
            )}

            {textField(
              "api_base",
              i18n.t("modelInfoView.fieldApiBase", { defaultValue: "API Base" }),
              i18n.t("modelInfoView.placeholderApiBase", { defaultValue: "Enter API base" }),
              localModelData.litellm_params?.api_base,
            )}
            {textField(
              "custom_llm_provider",
              i18n.t("modelInfoView.fieldCustomLlmProvider", { defaultValue: "Custom LLM Provider" }),
              i18n.t("modelInfoView.placeholderCustomLlmProvider", { defaultValue: "Enter custom LLM provider" }),
              localModelData.litellm_params?.custom_llm_provider,
            )}
            {textField(
              "organization",
              withRequirement(i18n.t("modelInfoView.fieldOrganization", { defaultValue: "Organization" }), false),
              i18n.t("modelInfoView.placeholderOrganization", { defaultValue: "Enter organization" }),
              localModelData.litellm_params?.organization,
            )}

            {numberField(
              "tpm",
              {
                label: i18n.t("modelInfoView.fieldTpm", { defaultValue: "TPM (Tokens per Minute)" }),
                placeholder: i18n.t("modelInfoView.placeholderTpm", { defaultValue: "Enter TPM" }),
              },
              localModelData.litellm_params?.tpm,
              boundedLimitInputLimits(TPM_BOUNDS),
            )}
            {numberField(
              "rpm",
              {
                label: i18n.t("modelInfoView.fieldRpm", { defaultValue: "RPM (Requests per Minute)" }),
                placeholder: i18n.t("modelInfoView.placeholderRpm", { defaultValue: "Enter RPM" }),
              },
              localModelData.litellm_params?.rpm,
              boundedLimitInputLimits(RPM_BOUNDS),
            )}
            {numberField(
              "max_retries",
              {
                label: i18n.t("modelInfoView.fieldMaxRetries", { defaultValue: "Max Retries" }),
                placeholder: i18n.t("modelInfoView.placeholderMaxRetries", { defaultValue: "Enter max retries" }),
              },
              localModelData.litellm_params?.max_retries,
              boundedLimitInputLimits(RETRIES_BOUNDS),
            )}
            {numberField(
              "timeout",
              {
                label: i18n.t("modelInfoView.fieldTimeout", { defaultValue: "Timeout (seconds)" }),
                placeholder: i18n.t("modelInfoView.placeholderTimeout", { defaultValue: "Enter timeout" }),
              },
              localModelData.litellm_params?.timeout,
              TIMEOUT_INPUT_LIMITS,
            )}
            {numberField(
              "stream_timeout",
              {
                label: i18n.t("modelInfoView.fieldStreamTimeout", { defaultValue: "Stream Timeout (seconds)" }),
                placeholder: i18n.t("modelInfoView.placeholderStreamTimeout", { defaultValue: "Enter stream timeout" }),
              },
              localModelData.litellm_params?.stream_timeout,
              TIMEOUT_INPUT_LIMITS,
            )}

            <div>
              <FieldLabel>
                {i18n.t("modelInfoView.fieldModelAccessGroups", { defaultValue: "Model Access Groups" })}
              </FieldLabel>
              {isEditing ? (
                tagsField(
                  "model_access_group",
                  (modelAccessGroups ?? []).map((group) => ({ value: group, label: group })),
                  i18n.t("modelInfoView.placeholderModelAccessGroups", {
                    defaultValue: "Select existing groups or type to create new ones",
                  }),
                )
              ) : (
                <Display>
                  <ChipList
                    values={localModelData.model_info?.access_groups}
                    emptyLabel={i18n.t("modelInfoView.noGroupsAssigned", { defaultValue: "No groups assigned" })}
                  />
                </Display>
              )}
            </div>

            <div>
              <FieldLabel>
                {i18n.t("modelInfoView.fieldGuardrails", { defaultValue: "Guardrails" })}
                <DocsHint
                  text={i18n.t("modelInfoView.tooltipGuardrails", {
                    defaultValue: "Apply safety guardrails to this model to filter content or enforce policies",
                  })}
                />
              </FieldLabel>
              {isEditing ? (
                tagsField(
                  "guardrails",
                  guardrailsList.map((name) => ({ value: name, label: name })),
                  i18n.t("modelInfoView.placeholderGuardrails", {
                    defaultValue: "Select existing guardrails or type to create new ones",
                  }),
                )
              ) : (
                <Display>
                  <ChipList
                    values={localModelData.litellm_params?.guardrails}
                    emptyLabel={i18n.t("modelInfoView.noGuardrailsAssigned", {
                      defaultValue: "No guardrails assigned",
                    })}
                  />
                </Display>
              )}
            </div>

            <div>
              <FieldLabel>
                {i18n.t("modelInfoEditForm.attached-knowledge-bases-rag", {
                  defaultValue: "Attached Knowledge Bases (RAG)",
                })}
                <DocsHint
                  text={i18n.t("modelInfoView.tooltipKnowledgeBases", {
                    defaultValue:
                      "Vector stores used for RAG. Every request to this model will automatically retrieve context from these knowledge bases.",
                  })}
                />
              </FieldLabel>
              {isEditing ? (
                <FormField control={form.control} name="vector_store_ids">
                  {({ value, onChange }) => (
                    <VectorStoreSelector
                      value={value as string[] | undefined}
                      onChange={onChange}
                      accessToken={accessToken || ""}
                      placeholder={i18n.t("modelInfoView.placeholderKnowledgeBases", {
                        defaultValue: "Select knowledge bases (optional)",
                      })}
                    />
                  )}
                </FormField>
              ) : (
                <Display>
                  <ChipList
                    values={localModelData.litellm_params?.vector_store_ids}
                    emptyLabel={i18n.t("modelInfoView.noKnowledgeBasesAttached", {
                      defaultValue: "No knowledge bases attached",
                    })}
                  />
                </Display>
              )}
            </div>

            <div>
              <FieldLabel>{i18n.t("modelInfoView.fieldTags", { defaultValue: "Tags" })}</FieldLabel>
              {isEditing ? (
                tagsField(
                  "tags",
                  Object.values(tagsList).map((tag: Tag) => ({ value: tag.name, label: tag.name })),
                  i18n.t("modelInfoView.placeholderTags", {
                    defaultValue: "Select existing tags or type to create new ones",
                  }),
                )
              ) : (
                <Display>
                  <ChipList
                    values={localModelData.litellm_params?.tags}
                    emptyLabel={i18n.t("modelInfoView.noTagsAssigned", { defaultValue: "No tags assigned" })}
                  />
                </Display>
              )}
            </div>

            <div>
              <FieldLabel>
                {i18n.t("modelInfoView.fieldExistingCredentials", { defaultValue: "Existing Credentials" })}
              </FieldLabel>
              {isEditing ? (
                <FormField control={form.control} name="litellm_credential_name">
                  {({ id, value, onChange }) => (
                    <>
                      <SearchSelect
                        inputId={id}
                        placeholder={i18n.t("modelInfoView.placeholderCredentials", {
                          defaultValue: "Select or search for existing credentials",
                        })}
                        options={credentialOptions(credentialsList)}
                        value={(value as string | null) ?? ""}
                        allowClear
                        onClear={() => onChange(null)}
                        onValueChange={(selected) => {
                          if (selected !== null) onChange(selected === "" ? null : selected);
                        }}
                      />
                      <CredentialNameHint
                        credentialName={value as string | null | undefined}
                        credentials={credentialsList}
                      />
                    </>
                  )}
                </FormField>
              ) : (
                <Display>
                  <AttachedCredential
                    credentialName={localModelData.litellm_params?.litellm_credential_name}
                    credentials={credentialsList}
                  />
                </Display>
              )}
            </div>

            {isWildcardModel && (
              <div>
                <FieldLabel>
                  {i18n.t("modelInfoView.fieldHealthCheckModel", { defaultValue: "Health Check Model" })}
                </FieldLabel>
                {isEditing ? (
                  <FormField control={form.control} name="health_check_model">
                    {({ id, value, onChange, onBlur }) => (
                      <Select
                        items={healthCheckModelOptions}
                        value={(value as string | null) ?? null}
                        onValueChange={onChange}
                      >
                        <SelectTrigger id={id} className="w-full" onBlur={onBlur}>
                          <SelectValue
                            placeholder={i18n.t("modelInfoView.placeholderHealthCheckModel", {
                              defaultValue: "Select existing health check model",
                            })}
                          />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={null}>{i18n.t("common.none", { defaultValue: "None" })}</SelectItem>
                          {healthCheckModelOptions.map((option) => (
                            <SelectItem key={option.value} value={option.value}>
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  </FormField>
                ) : (
                  <Display>
                    {localModelData.model_info?.health_check_model ||
                      i18n.t("modelInfoView.notSet", { defaultValue: "Not Set" })}
                  </Display>
                )}
              </div>
            )}

            {isEditing ? (
              <>
                <FormField
                  control={form.control}
                  name="cache_control"
                  label={
                    <>
                      {i18n.t("addModel.cacheControlSettings.injectionPointsLabel", {
                        defaultValue: CACHE_CONTROL_LABEL,
                      })}
                      <Hint
                        text={i18n.t("addModel.cacheControlSettings.injectionPointsTooltip", {
                          defaultValue: CACHE_CONTROL_TOOLTIP,
                        })}
                      />
                    </>
                  }
                  orientation="horizontal"
                >
                  {({ id, value, onChange, onBlur }) => (
                    <Switch
                      id={id}
                      onBlur={onBlur}
                      checked={Boolean(value)}
                      onCheckedChange={(checked: boolean) => {
                        onChange(checked);
                        setShowCacheControl(checked);
                      }}
                    />
                  )}
                </FormField>
                {showCacheControl && (
                  <FormField control={form.control} name="cache_control_injection_points">
                    {({ value, onChange }) => (
                      <CacheControlInjectionPoints
                        value={(value as CacheControlInjectionPoint[]) ?? []}
                        onChange={onChange}
                      />
                    )}
                  </FormField>
                )}
              </>
            ) : (
              <div>
                <FieldLabel>{i18n.t("modelInfoView.fieldCacheControl", { defaultValue: "Cache Control" })}</FieldLabel>
                <Display>
                  {localModelData.litellm_params?.cache_control_injection_points ? (
                    <div>
                      <p>{i18n.t("common.enabled", { defaultValue: "Enabled" })}</p>
                      <div className="mt-2">
                        {localModelData.litellm_params.cache_control_injection_points.map((point: any, i: number) => (
                          <div key={i} className="mb-1 text-sm text-muted-foreground">
                            {i18n.t("modelInfoView.cacheControlLocation", {
                              defaultValue: "Location: {{location}},",
                              location: point.location,
                            })}
                            {point.role && (
                              <span>
                                {" "}
                                {i18n.t("modelInfoView.cacheControlRole", {
                                  defaultValue: "Role: {{role}}",
                                  role: point.role,
                                })}
                              </span>
                            )}
                            {point.index !== undefined && (
                              <span>
                                {" "}
                                {i18n.t("modelInfoView.cacheControlIndex", {
                                  defaultValue: "Index: {{index}}",
                                  index: point.index,
                                })}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    i18n.t("common.disabled", { defaultValue: "Disabled" })
                  )}
                </Display>
              </div>
            )}

            <div>
              <FieldLabel>{i18n.t("modelInfoView.fieldModelInfo", { defaultValue: "Model Info" })}</FieldLabel>
              {isEditing ? (
                <FormField control={form.control} name="model_info">
                  {({ value, ...control }) => (
                    <Textarea
                      {...control}
                      rows={4}
                      placeholder={'{"gpt-4": 100, "claude-v1": 200}'}
                      defaultValue={JSON.stringify(modelData.model_info, null, 2)}
                    />
                  )}
                </FormField>
              ) : (
                <Display>
                  <pre className="mt-1 overflow-auto rounded-sm bg-muted p-2 text-xs">
                    {JSON.stringify(localModelData.model_info, null, 2)}
                  </pre>
                </Display>
              )}
            </div>

            <div>
              <FieldLabel>
                {i18n.t("modelInfoEditForm.litellm-params", { defaultValue: "网关参数" })}
                <DocsHint
                  text={i18n.t("modelInfoView.tooltipLitellmParams", {
                    defaultValue:
                      "Optional litellm params used for making a litellm.completion() call. Some params are automatically added by LiteLLM.",
                  })}
                />
              </FieldLabel>
              {isEditing ? (
                <FormField control={form.control} name="litellm_extra_params">
                  {({ value, ...control }) => (
                    <Textarea
                      {...control}
                      value={(value as string) ?? ""}
                      rows={4}
                      placeholder={'{\n  "rpm": 100,\n  "timeout": 0,\n  "stream_timeout": 0\n}'}
                    />
                  )}
                </FormField>
              ) : (
                <Display>
                  <pre className="mt-1 overflow-auto rounded-sm bg-muted p-2 text-xs">
                    {JSON.stringify(localModelData.litellm_params, null, 2)}
                  </pre>
                </Display>
              )}
            </div>

            {!HIDE_MODEL_TEAM_FIELD && (
              <div>
                <FieldLabel>
                  {withRequirement(i18n.t("modelInfoView.fieldTeam", { defaultValue: "Team" }), false)}
                </FieldLabel>
                {isEditing ? (
                  <FormField control={form.control} name="team_id">
                    {({ id, value, onChange, onBlur }) => {
                      const selected = value as string | undefined;
                      const items = (teams ?? []).map((team) => ({
                        value: team.team_id,
                        label: team.team_alias ? `${team.team_alias} (${team.team_id})` : team.team_id,
                      }));
                      const noTeam = i18n.t("modelInfoView.noTeam", { defaultValue: "No Team" });
                      return (
                        <Select
                          items={[{ value: NO_TEAM_VALUE, label: noTeam }, ...items]}
                          value={selected === undefined ? null : selected || NO_TEAM_VALUE}
                          onValueChange={(next: string | null) => onChange(next === NO_TEAM_VALUE ? "" : next ?? "")}
                        >
                          <SelectTrigger id={id} className="w-full" onBlur={onBlur}>
                            <SelectValue
                              placeholder={i18n.t("modelTeamSelect.select-a-team", { defaultValue: "Select a team" })}
                            />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value={NO_TEAM_VALUE}>{noTeam}</SelectItem>
                            {items.map((item) => (
                              <SelectItem key={item.value} value={item.value}>
                                {item.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      );
                    }}
                  </FormField>
                ) : (
                  <Display>
                    {teamAlias
                      ? `${teamAlias} (${localModelData.model_info?.team_id})`
                      : localModelData.model_info?.team_id ||
                        i18n.t("modelInfoView.noTeam", { defaultValue: "No Team" })}
                  </Display>
                )}
              </div>
            )}
          </div>

          {isEditing && (
            <div className="mt-6 flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={cancel} disabled={isSaving}>
                {i18n.t("common.cancel", { defaultValue: "Cancel" })}
              </Button>
              <Button type="submit" disabled={isSaving} aria-busy={isSaving}>
                {isSaving && <UiLoadingSpinner className="size-4" />}
                {i18n.t("modelInfoView.saveChanges", { defaultValue: "Save Changes" })}
              </Button>
            </div>
          )}
        </div>
      </form>
    </TooltipProvider>
  );
};

export default ModelInfoEditForm;
