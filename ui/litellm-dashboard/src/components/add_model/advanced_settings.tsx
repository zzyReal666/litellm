import React from "react";
import type { TFunction } from "i18next";
import { Trans, useTranslation } from "react-i18next";
import { MultiSelect } from "@/components/shared/MultiSelect";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { SimpleTooltip } from "@/components/ui/tooltip";
import type { Dayjs } from "dayjs";
import { ChevronDown } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import NumericalInput from "../shared/numerical_input";
import {
  MAX_AMOUNT_DECIMALS,
  MAX_LIMIT_DIGITS,
  MAX_MODEL_PRICE_DIGITS,
  isValidModelPriceValue,
} from "@/lib/forms/rateLimitField";
import { Textarea } from "@/components/ui/textarea";
import { Team } from "../key_team_helpers/key_list";
import { validatorRules } from "../common_components/formRules";
import { labelWithHint } from "@/components/shared/form/LabelWithHint";
import { MountedFormField } from "../common_components/MountedFormField";
import { UtcDateTimeInput } from "@/components/shared/form/UtcDateTimeInput";
import CacheControlInjectionPoints, {
  CACHE_CONTROL_LABEL,
  CACHE_CONTROL_TOOLTIP,
  NEW_CACHE_CONTROL_POINT,
} from "./cache_control_settings";
import VectorStoreSelector from "../vector_store_management/VectorStoreSelector";
import { Tag } from "../tag_management/types";
import { formItemValidateJSON } from "../../utils/textUtils";
import {
  PTU_COUNT_FIELD,
  PTU_RATE_FIELD,
  PTU_START_FIELD,
  ptuCountRules,
  ptuNoUsageCostRule,
  ptuPairRule,
  ptuRateRules,
  ptuStartRequiredRule,
  ptuWindowOrderRule,
  PTU_END_FIELD,
} from "../../utils/ptuValidation";
import { usePtuCostAttributionEnabled } from "@/app/(dashboard)/hooks/uiSettings/usePtuCostAttributionEnabled";
import i18n from "@/lib/i18n";

interface AdvancedSettingsProps {
  showAdvancedSettings: boolean;
  setShowAdvancedSettings: (show: boolean) => void;
  teams?: Team[] | null;
  guardrailsList: string[];
  tagsList: Record<string, Tag>;
  accessToken: string;
}

const USAGE_COST_FIELDS = [
  "input_cost_per_token",
  "output_cost_per_token",
  "cache_read_input_token_cost",
  "cache_creation_input_token_cost",
  "input_cost_per_second",
];

const REVALIDATED_WHEN_PTU_COUNT_CHANGES = [PTU_RATE_FIELD, PTU_START_FIELD, ...USAGE_COST_FIELDS];

const PRICING_MODEL_ITEMS = [
  {
    value: "per_token",
    labelKey: "addModel.advancedSettings.perMillionTokens",
    label: i18n.t("addModel.advancedSettings.perMillionTokens", { defaultValue: "Per Million Tokens" }),
  },
  {
    value: "per_second",
    labelKey: "addModel.advancedSettings.perSecond",
    label: i18n.t("addModel.advancedSettings.perSecond", { defaultValue: "Per Second" }),
  },
] as const;

const validateNumber = (t: TFunction) => (_: unknown, value: unknown) => {
  if (!value) {
    return Promise.resolve();
  }
  if (isNaN(Number(value)) || Number(value) < 0) {
    return Promise.reject(
      t("addModel.advancedSettings.validateNumberError", { defaultValue: "Please enter a valid positive number" }),
    );
  }
  return Promise.resolve();
};

const validateAmount = (t: TFunction) => (_: unknown, value: unknown) => {
  if (isValidModelPriceValue(value)) {
    return Promise.resolve();
  }
  return Promise.reject(
    new Error(
      t("validation.modelPriceRange", {
        defaultValue:
          "Enter an amount from 0 to {{max}} per million tokens with at most six decimals, or leave empty for unlimited",
        max: 1000,
      }),
    ),
  );
};

const usageCostRules = (t: TFunction) => ({
  deps: [PTU_COUNT_FIELD],
  validate: validatorRules({ validator: validateAmount(t) }, ptuNoUsageCostRule(PTU_COUNT_FIELD)),
});

const AdvancedSettings: React.FC<AdvancedSettingsProps> = ({
  showAdvancedSettings,
  setShowAdvancedSettings,
  teams,
  guardrailsList,
  tagsList,
  accessToken,
}) => {
  const [customPricing, setCustomPricing] = React.useState(false);
  const { t } = useTranslation();
  const [pricingModel, setPricingModel] = React.useState<"per_token" | "per_second">("per_token");
  const [showCacheControl, setShowCacheControl] = React.useState(false);
  const ptuCostAttributionEnabled = usePtuCostAttributionEnabled();

  const handlePricingModelChange =
    (onChange: (value: string) => void) =>
    (value: "per_token" | "per_second" | null): void => {
      if (value === null) return;
      onChange(value);
      setPricingModel(value);
    };

  return (
    <>
      <Collapsible className="mt-2 mb-4 overflow-hidden rounded-lg border">
        <CollapsibleTrigger className="group/section flex w-full items-center justify-between px-4 py-3 text-left">
          <b>{t("addModel.advancedSettings.title", { defaultValue: "Advanced Settings" })}</b>
          <ChevronDown className="size-5 shrink-0 text-muted-foreground transition-transform group-data-[panel-open]/section:rotate-180" />
        </CollapsibleTrigger>
        <CollapsibleContent className="px-4 pb-3">
          <div className="rounded-lg">
            <MountedFormField
              name="custom_pricing"
              label={t("addModel.advancedSettings.customPricingLabel", { defaultValue: "Custom Pricing" })}
              className="mb-4"
            >
              {(control) => (
                <Switch
                  id={control.id}
                  checked={control.value === true}
                  onCheckedChange={(checked) => {
                    control.onChange(checked);
                    setCustomPricing(checked);
                  }}
                />
              )}
            </MountedFormField>

            <MountedFormField
              name="vector_store_ids"
              label={
                <span>
                  {t("addModel.advancedSettings.attachedKnowledgeBasesLabel", {
                    defaultValue: "Attached Knowledge Bases (RAG)",
                  })}{" "}
                  <SimpleTooltip
                    content={t("addModel.advancedSettings.attachedKnowledgeBasesTooltip", {
                      defaultValue:
                        "Vector stores to use for RAG. Every request to this model will automatically retrieve context from these knowledge bases.",
                    })}
                  ></SimpleTooltip>
                </span>
              }
              className="mt-4"
              help={t("addModel.advancedSettings.attachedKnowledgeBasesHelp", {
                defaultValue:
                  "Select vector stores to attach. Requests to this model will automatically use these for RAG. Set up vector stores in Tools > Vector Stores.",
              })}
            >
              {(control) => (
                <VectorStoreSelector
                  onChange={control.onChange}
                  value={control.value as string[] | undefined}
                  accessToken={accessToken}
                  placeholder={t("addModel.advancedSettings.knowledgeBasesPlaceholder", {
                    defaultValue: "Select knowledge bases (optional)",
                  })}
                />
              )}
            </MountedFormField>

            <MountedFormField
              name="guardrails"
              label={
                <span>
                  {t("addModel.advancedSettings.guardrailsLabel", { defaultValue: "Guardrails" })}{" "}
                  <SimpleTooltip
                    content={t("addModel.advancedSettings.guardrailsTooltip", {
                      defaultValue: "Apply safety guardrails to this key to filter content or enforce policies",
                    })}
                  ></SimpleTooltip>
                </span>
              }
              className="mt-4"
              help={t("addModel.advancedSettings.guardrailsHelp", {
                defaultValue: "Select existing guardrails. Go to 'Guardrails' tab to create new guardrails.",
              })}
            >
              {(control) => (
                <MultiSelect
                  id={control.id}
                  placeholder={t("addModel.advancedSettings.guardrailsPlaceholder", {
                    defaultValue: "Select or enter guardrails",
                  })}
                  emptyText={t("addModel.advancedSettings.guardrailsEmptyText", {
                    defaultValue: "Type to add a guardrail",
                  })}
                  value={(control.value as string[] | undefined) ?? []}
                  onValueChange={control.onChange}
                  options={guardrailsList.map((name) => ({ value: name, label: name }))}
                  allowCustomValues
                />
              )}
            </MountedFormField>

            <MountedFormField
              name="tags"
              label={t("addModel.advancedSettings.tagsLabel", { defaultValue: "Tags" })}
              className="mb-4"
            >
              {(control) => (
                <MultiSelect
                  id={control.id}
                  placeholder={t("addModel.advancedSettings.tagsPlaceholder", { defaultValue: "Select or enter tags" })}
                  emptyText={t("addModel.advancedSettings.tagsEmptyText", { defaultValue: "Type to add a tag" })}
                  value={(control.value as string[] | undefined) ?? []}
                  onValueChange={control.onChange}
                  options={Object.values(tagsList).map((tag) => ({
                    value: tag.name,
                    label: tag.name,
                    description: tag.description || undefined,
                  }))}
                  allowCustomValues
                />
              )}
            </MountedFormField>

            {ptuCostAttributionEnabled && (
              <>
                <MountedFormField
                  name={PTU_COUNT_FIELD}
                  label={labelWithHint(
                    t("addModel.advancedSettings.ptuCountLabel", { defaultValue: "PTU Count" }),
                    t("addModel.advancedSettings.ptuCountTooltip", {
                      defaultValue:
                        "Provisioned throughput units for this deployment. Set together with Cost per PTU / Hour and a Team to attribute a flat daily cost.",
                    }),
                  )}
                  rules={{
                    deps: REVALIDATED_WHEN_PTU_COUNT_CHANGES,
                    validate: validatorRules(
                      { validator: validateNumber(t) },
                      ...ptuCountRules,
                      ptuPairRule(PTU_RATE_FIELD),
                    ),
                  }}
                  className="mb-4"
                >
                  {(control) => (
                    <NumericalInput
                      id={control.id}
                      value={(control.value as string | undefined) ?? ""}
                      onChange={control.onChange}
                      onBlur={control.onBlur}
                      placeholder={i18n.t("modelInfoEditForm.placeholderPtuCount", { defaultValue: "e.g. 15" })}
                      min={1}
                      step={1}
                      maxLength={MAX_LIMIT_DIGITS}
                    />
                  )}
                </MountedFormField>

                <MountedFormField
                  name={PTU_RATE_FIELD}
                  label={labelWithHint(
                    t("addModel.advancedSettings.ptuRateLabel", {
                      defaultValue: "Calculated Cost per PTU / Hour (CNY)",
                    }),
                    t("addModel.advancedSettings.ptuRateTooltip", {
                      defaultValue:
                        "Flat cost = PTU count * this rate * active hours, attributed to the deployment's team.",
                    }),
                  )}
                  rules={{
                    deps: [PTU_COUNT_FIELD],
                    validate: validatorRules(
                      { validator: validateNumber(t) },
                      ...ptuRateRules,
                      ptuPairRule(PTU_COUNT_FIELD),
                    ),
                  }}
                  className="mb-4"
                >
                  {(control) => (
                    <NumericalInput
                      id={control.id}
                      value={(control.value as string | undefined) ?? ""}
                      onChange={control.onChange}
                      onBlur={control.onBlur}
                      placeholder={i18n.t("modelInfoEditForm.placeholderPtuRate", { defaultValue: "e.g. 2.00" })}
                      min={0}
                      maxLength={MAX_LIMIT_DIGITS}
                      maxDecimals={MAX_AMOUNT_DECIMALS}
                    />
                  )}
                </MountedFormField>

                <MountedFormField
                  name={PTU_START_FIELD}
                  label={labelWithHint(
                    t("addModel.advancedSettings.ptuStartLabel", { defaultValue: "PTU Effective From (UTC)" }),
                    t("addModel.advancedSettings.ptuStartTooltip", {
                      defaultValue:
                        "Start of the PTU window, required when PTU Count is set. Flat cost accrues by the hour within the window; a window opening at 23:00 charges one hour that day.",
                    }),
                  )}
                  rules={{
                    deps: [PTU_END_FIELD],
                    validate: validatorRules(
                      ptuStartRequiredRule(PTU_COUNT_FIELD),
                      ptuWindowOrderRule(PTU_END_FIELD, "start"),
                    ),
                  }}
                  className="mb-4"
                >
                  {(control) => (
                    <UtcDateTimeInput
                      id={control.id}
                      value={control.value as Dayjs | null}
                      onChange={control.onChange}
                      onBlur={control.onBlur}
                    />
                  )}
                </MountedFormField>

                <MountedFormField
                  name={PTU_END_FIELD}
                  label={labelWithHint(
                    t("addModel.advancedSettings.ptuEndLabel", { defaultValue: "PTU Effective To (UTC)" }),
                    t("addModel.advancedSettings.ptuEndTooltip", {
                      defaultValue: "Optional end of the PTU window (exclusive). Leave blank for open-ended.",
                    }),
                  )}
                  rules={{
                    deps: [PTU_START_FIELD],
                    validate: validatorRules(ptuWindowOrderRule(PTU_START_FIELD, "end")),
                  }}
                  className="mb-4"
                >
                  {(control) => (
                    <UtcDateTimeInput
                      id={control.id}
                      value={control.value as Dayjs | null}
                      onChange={control.onChange}
                      onBlur={control.onBlur}
                    />
                  )}
                </MountedFormField>
              </>
            )}

            {customPricing && (
              <div className="ml-6 pl-4 border-l-2 border-border">
                <MountedFormField
                  name="pricing_model"
                  label={t("addModel.advancedSettings.pricingModelLabel", { defaultValue: "Pricing Model" })}
                  className="mb-4"
                >
                  {(control) => (
                    <Select
                      items={PRICING_MODEL_ITEMS}
                      value={(control.value as "per_token" | "per_second" | undefined) ?? "per_token"}
                      onValueChange={handlePricingModelChange(control.onChange)}
                    >
                      <SelectTrigger id={control.id} onBlur={control.onBlur} className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {PRICING_MODEL_ITEMS.map((item) => (
                          <SelectItem key={item.value} value={item.value}>
                            {t(item.labelKey, { defaultValue: item.label })}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </MountedFormField>

                {pricingModel === "per_token" ? (
                  <>
                    <MountedFormField
                      name="input_cost_per_token"
                      label={t("addModel.advancedSettings.inputCostLabel", {
                        defaultValue: "Input Cost (per 1M tokens)",
                      })}
                      rules={usageCostRules(t)}
                      className="mb-4"
                    >
                      {(control) => (
                        <NumericalInput
                          id={control.id}
                          value={(control.value as string | undefined) ?? ""}
                          onChange={control.onChange}
                          onBlur={control.onBlur}
                          min={0}
                          maxLength={MAX_MODEL_PRICE_DIGITS}
                          maxDecimals={MAX_AMOUNT_DECIMALS}
                        />
                      )}
                    </MountedFormField>
                    <MountedFormField
                      name="output_cost_per_token"
                      label={t("addModel.advancedSettings.outputCostLabel", {
                        defaultValue: "Output Cost (per 1M tokens)",
                      })}
                      rules={usageCostRules(t)}
                      className="mb-4"
                    >
                      {(control) => (
                        <NumericalInput
                          id={control.id}
                          value={(control.value as string | undefined) ?? ""}
                          onChange={control.onChange}
                          onBlur={control.onBlur}
                          min={0}
                          maxLength={MAX_MODEL_PRICE_DIGITS}
                          maxDecimals={MAX_AMOUNT_DECIMALS}
                        />
                      )}
                    </MountedFormField>
                    <MountedFormField
                      name="cache_read_input_token_cost"
                      label={labelWithHint(
                        t("addModel.advancedSettings.cacheReadCostLabel", {
                          defaultValue: "Cache Read Cost (per 1M tokens)",
                        }),
                        t("addModel.advancedSettings.cacheReadCostTooltip", {
                          defaultValue: "If left blank, defaults to Input Cost.",
                        }),
                      )}
                      rules={usageCostRules(t)}
                      className="mb-4"
                    >
                      {(control) => (
                        <NumericalInput
                          id={control.id}
                          value={(control.value as string | undefined) ?? ""}
                          onChange={control.onChange}
                          onBlur={control.onBlur}
                          placeholder={t("addModel.advancedSettings.cacheReadCostPlaceholder", {
                            defaultValue: "Defaults to Input Cost if blank",
                          })}
                          min={0}
                          maxLength={MAX_MODEL_PRICE_DIGITS}
                          maxDecimals={MAX_AMOUNT_DECIMALS}
                        />
                      )}
                    </MountedFormField>
                    <MountedFormField
                      name="cache_creation_input_token_cost"
                      label={labelWithHint(
                        t("addModel.advancedSettings.cacheWriteCostLabel", {
                          defaultValue: "Cache Write Cost (per 1M tokens)",
                        }),
                        t("addModel.advancedSettings.cacheWriteCostTooltip", {
                          defaultValue:
                            "If left blank, defaults to Input Cost (the backend falls back to input_cost_per_token when no cache-write rate is set).",
                        }),
                      )}
                      rules={usageCostRules(t)}
                      className="mb-4"
                    >
                      {(control) => (
                        <NumericalInput
                          id={control.id}
                          value={(control.value as string | undefined) ?? ""}
                          onChange={control.onChange}
                          onBlur={control.onBlur}
                          placeholder={t("addModel.advancedSettings.cacheWriteCostPlaceholder", {
                            defaultValue: "Defaults to Input Cost if blank",
                          })}
                          min={0}
                          maxLength={MAX_MODEL_PRICE_DIGITS}
                          maxDecimals={MAX_AMOUNT_DECIMALS}
                        />
                      )}
                    </MountedFormField>
                  </>
                ) : (
                  <MountedFormField
                    name="input_cost_per_second"
                    label={t("addModel.advancedSettings.costPerSecondLabel", { defaultValue: "Cost Per Second" })}
                    rules={{ validate: (rule: unknown, value: unknown) => validateNumber(t)(rule, value).then(() => true) }}
                    className="mb-4"
                  >
                    {(control) => (
                      <NumericalInput
                        id={control.id}
                        value={(control.value as string | undefined) ?? ""}
                        onChange={control.onChange}
                        onBlur={control.onBlur}
                        min={0}
                        maxLength={MAX_LIMIT_DIGITS}
                        maxDecimals={8}
                      />
                    )}
                  </MountedFormField>
                )}
              </div>
            )}

            <MountedFormField
              name="use_in_pass_through"
              label={labelWithHint(
                t("addModel.advancedSettings.useInPassThroughLabel", { defaultValue: "Use in pass through routes" }),
                <Trans
                  i18nKey="addModel.advancedSettings.useInPassThroughTooltip"
                  defaults="Allow using these credentials in pass through routes. <learnMoreLink>Learn more</learnMoreLink>"
                  components={{
                    learnMoreLink: <span />,
                  }}
                />,
              )}
              className="mb-4 mt-4"
            >
              {(control) => (
                <Switch id={control.id} checked={control.value === true} onCheckedChange={control.onChange} />
              )}
            </MountedFormField>

            <MountedFormField
              name="cache_control"
              label={labelWithHint(
                t("addModel.cacheControlSettings.injectionPointsLabel", { defaultValue: CACHE_CONTROL_LABEL }),
                t("addModel.cacheControlSettings.injectionPointsTooltip", { defaultValue: CACHE_CONTROL_TOOLTIP }),
              )}
              className="mb-4"
            >
              {(control) => (
                <Switch
                  id={control.id}
                  checked={control.value === true}
                  onCheckedChange={(checked) => {
                    control.onChange(checked);
                    setShowCacheControl(checked);
                  }}
                />
              )}
            </MountedFormField>

            {showCacheControl && (
              <MountedFormField name="cache_control_injection_points" defaultValue={[NEW_CACHE_CONTROL_POINT]} bare>
                {(control) => (
                  <CacheControlInjectionPoints
                    value={control.value as React.ComponentProps<typeof CacheControlInjectionPoints>["value"]}
                    onChange={control.onChange}
                  />
                )}
              </MountedFormField>
            )}
            <MountedFormField
              name="litellm_extra_params"
              label={labelWithHint(
                t("addModel.advancedSettings.litellmParamsLabel", { defaultValue: "网关参数" }),
                t("addModel.advancedSettings.litellmParamsTooltip", {
                  defaultValue: "Optional litellm params used for making a litellm.completion() call.",
                }),
              )}
              className="mb-4 mt-4"
              rules={{ validate: validatorRules({ validator: formItemValidateJSON }) }}
            >
              {(control) => (
                <Textarea
                  id={control.id}
                  value={(control.value as string | undefined) ?? ""}
                  onChange={control.onChange}
                  onBlur={control.onBlur}
                  rows={4}
                  placeholder='{
                  "rpm": 100,
                  "timeout": 0,
                  "stream_timeout": 0
                }'
                />
              )}
            </MountedFormField>
            <div className="grid grid-cols-24 mb-4">
              <p className="col-start-11 col-span-10 text-muted-foreground text-sm">
                <Trans
                  i18nKey="addModel.advancedSettings.litellmParamsHelpTextWithLink"
                  defaults="Pass JSON of litellm supported params <completionLink>litellm.completion() call</completionLink>"
                  components={{
                    completionLink: <span />,
                  }}
                />
              </p>
            </div>
            <MountedFormField
              name="model_info_params"
              label={labelWithHint(
                t("addModel.advancedSettings.modelInfoLabel", { defaultValue: "Model Info" }),
                t("addModel.advancedSettings.modelInfoTooltip", {
                  defaultValue: "Optional model info params. Returned when calling `/model/info` endpoint.",
                }),
              )}
              className="mb-0"
              rules={{ validate: validatorRules({ validator: formItemValidateJSON }) }}
            >
              {(control) => (
                <Textarea
                  id={control.id}
                  value={(control.value as string | undefined) ?? ""}
                  onChange={control.onChange}
                  onBlur={control.onBlur}
                  rows={4}
                  placeholder='{
                  "mode": "chat"
                }'
                />
              )}
            </MountedFormField>
          </div>
        </CollapsibleContent>
      </Collapsible>
    </>
  );
};

export default AdvancedSettings;
