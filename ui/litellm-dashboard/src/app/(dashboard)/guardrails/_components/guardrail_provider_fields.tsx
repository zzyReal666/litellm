import { useTranslation } from "react-i18next";
import React, { useState, useEffect } from "react";
import {
  guardrail_provider_map,
  populateGuardrailProviders,
  populateGuardrailProviderMap,
  shouldRenderContentFilterConfigSettings,
} from "./guardrail_info_helpers";
import { getGuardrailProviderSpecificParams } from "@/components/networking";
import { MultiSelect } from "@/components/shared/MultiSelect";
import { PasswordInput } from "@/components/shared/PasswordInput";
import NumericalInput from "@/components/shared/numerical_input";
import { FieldGroup } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Textarea } from "@/components/ui/textarea";
import i18n from "@/lib/i18n";
import {
  providerParamDescription,
  providerParamFieldLabel,
  providerParamOptionLabel,
} from "./guardrail_display_labels";
import { toast } from "@/lib/toast";
import { UiLoadingSpinner } from "@/components/ui/ui-loading-spinner";
import {
  asStringArray,
  asText,
  GuardrailField,
  labelWithHint,
  readRecord,
  requiredRule,
  type GuardrailFieldControlProps,
  type GuardrailFieldRules,
  type GuardrailFormControl,
} from "./GuardrailFormField";

interface GuardrailProviderFieldsProps {
  selectedProvider: string | null;
  control: GuardrailFormControl;
  accessToken?: string | null;
  providerParams?: ProviderParamsResponse | null;
  value?: Record<string, unknown> | null;
}

interface ProviderParam {
  param: string;
  description: string;
  required: boolean;
  default_value?: string | number;
  options?: string[];
  type?: string;
  fields?: { [key: string]: ProviderParam };
  dict_key_options?: string[];
  dict_value_type?: string;
  min?: number;
  max?: number;
  step?: number;
}

interface ProviderParamsResponse {
  [provider: string]: { [key: string]: ProviderParam };
}

const isSecretKey = (fieldKey: string): boolean =>
  fieldKey.includes("password") || fieldKey.includes("secret") || fieldKey.includes("key");

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

// Object fields hold the raw text while the user types, so submission must be
// blocked until the value parses to a plain JSON object (or is cleared).
const jsonObjectRule = (fieldKey: string): GuardrailFieldRules => ({
  validate: (value: unknown) =>
    value === undefined || isPlainObject(value)
      ? true
      : i18n.t("guardrails.guardrailProviderFields.invalidJsonObjectField", {
          fieldKey: providerParamFieldLabel(fieldKey),
          defaultValue: "{{fieldKey}} must be a valid JSON object",
        }),
});

// Commits a parsed object (or undefined for a cleared field) to the form on
// blur; anything else stays as raw text so jsonObjectRule blocks submission.
const commitObjectField = (raw: string, onChange: (value: unknown) => void): void => {
  const next = raw.trim();
  if (next === "") {
    onChange(undefined);
    return;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(next);
  } catch {
    parsed = next;
  }
  if (isPlainObject(parsed)) {
    onChange(parsed);
    return;
  }
  toast.error(
    i18n.t("guardrails.guardrailProviderFields.invalidJsonObject", {
      defaultValue: "Enter a valid JSON object for this configuration",
    }),
  );
  onChange(next);
};

const fieldRules = (field: ProviderParam, fieldKey: string): GuardrailFieldRules | undefined => {
  if (field.type === "object") {
    return jsonObjectRule(fieldKey);
  }
  return field.required
    ? requiredRule(
        i18n.t("guardrails.guardrailProviderFields.fieldRequired", {
          fieldKey: providerParamFieldLabel(fieldKey),
          defaultValue: "{{fieldKey}} is required",
        }),
      )
    : undefined;
};

interface ObjectFieldInputProps {
  id?: string;
  name?: string;
  value: unknown;
  placeholder?: string;
  onChange: (value: unknown) => void;
  onBlur: () => void;
  aria: Record<string, unknown>;
}

const serializeObjectField = (value: unknown): string =>
  typeof value === "object" && value !== null ? JSON.stringify(value, null, 2) : asText(value);

const ObjectFieldInput: React.FC<ObjectFieldInputProps> = ({
  id,
  name,
  value,
  placeholder,
  onChange,
  onBlur,
  aria,
}) => {
  const [raw, setRaw] = React.useState(() => serializeObjectField(value));
  const [lastValue, setLastValue] = React.useState(value);

  if (value !== lastValue) {
    setLastValue(value);
    setRaw(serializeObjectField(value));
  }

  return (
    <Textarea
      id={id}
      name={name}
      placeholder={placeholder}
      value={raw}
      onChange={(event) => setRaw(event.target.value)}
      onBlur={(event) => {
        commitObjectField(event.target.value, onChange);
        onBlur();
      }}
      {...aria}
    />
  );
};

interface ProviderFieldInputProps {
  descriptor: ProviderParam;
  fieldKey: string;
  providerKey: string | null;
  control: GuardrailFieldControlProps;
}

const ProviderFieldInput: React.FC<ProviderFieldInputProps> = ({ descriptor, fieldKey, providerKey, control }) => {
  const { t } = useTranslation();
  const { id, value, onChange, onBlur, ref, name, ...aria } = control;
  const description = providerParamDescription(providerKey, fieldKey, descriptor.description);
  const optionItems = (descriptor.options ?? []).map((option) => ({
    label: providerParamOptionLabel(option),
    value: option,
  }));
  const booleanItems = [
    { label: t("guardrails.guardrailProviderFields.trueLabel", { defaultValue: "True" }), value: true },
    { label: t("guardrails.guardrailProviderFields.falseLabel", { defaultValue: "False" }), value: false },
  ];

  if (descriptor.type === "select" && descriptor.options) {
    return (
      <Select items={optionItems} value={asText(value) || null} onValueChange={(next: string | null) => onChange(next)}>
        <SelectTrigger id={id} className="w-full" {...aria}>
          <SelectValue placeholder={description} />
        </SelectTrigger>
        <SelectContent>
          {optionItems.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }

  if (descriptor.type === "multiselect" && descriptor.options) {
    return (
      <MultiSelect
        id={id}
        options={optionItems}
        value={asStringArray(value)}
        onValueChange={onChange}
        placeholder={description}
      />
    );
  }

  if (descriptor.type === "bool" || descriptor.type === "boolean") {
    return (
      <Select
        items={booleanItems}
        value={typeof value === "boolean" ? value : null}
        onValueChange={(next: boolean | null) => onChange(next)}
      >
        <SelectTrigger id={id} className="w-full" {...aria}>
          <SelectValue placeholder={description} />
        </SelectTrigger>
        <SelectContent>
          {booleanItems.map((item) => (
            <SelectItem key={String(item.value)} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }

  if (descriptor.type === "percentage" && descriptor.min != null && descriptor.max != null) {
    return (
      <div className="w-full">
        <Slider
          id={id}
          min={descriptor.min}
          max={descriptor.max}
          step={descriptor.step ?? 0.1}
          value={typeof value === "number" ? value : descriptor.min}
          onValueChange={(next: number | readonly number[]) => onChange(Array.isArray(next) ? next[0] : next)}
          onBlur={onBlur}
        />
        <div className="mt-1 flex justify-between text-xs text-muted-foreground">
          <span>0%</span>
          <span>50%</span>
          <span>100%</span>
        </div>
      </div>
    );
  }

  if (descriptor.type === "object") {
    return (
      <ObjectFieldInput
        id={id}
        name={name}
        value={value}
        placeholder={description}
        onChange={onChange}
        onBlur={onBlur}
        aria={aria}
      />
    );
  }

  if (descriptor.type === "number") {
    return (
      <NumericalInput
        id={id}
        name={name}
        step={1}
        placeholder={description}
        value={asText(value)}
        onChange={onChange}
        onBlur={onBlur}
        {...aria}
      />
    );
  }

  if (isSecretKey(fieldKey)) {
    return (
      <PasswordInput
        id={id}
        name={name}
        ref={ref}
        placeholder={description}
        value={asText(value)}
        onChange={onChange}
        onBlur={onBlur}
        {...aria}
      />
    );
  }

  return (
    <Input
      id={id}
      name={name}
      ref={ref}
      placeholder={description}
      value={asText(value)}
      onChange={onChange}
      onBlur={onBlur}
      {...aria}
    />
  );
};

const GuardrailProviderFields: React.FC<GuardrailProviderFieldsProps> = ({
  selectedProvider,
  control,
  accessToken,
  providerParams: providerParamsProp = null,
  value = null,
}) => {
  const [loading, setLoading] = useState(false);
  const [providerParams, setProviderParams] = useState<ProviderParamsResponse | null>(providerParamsProp);
  const [error, setError] = useState<string | null>(null);

  // Fetch provider-specific parameters when component mounts
  useEffect(() => {
    if (providerParamsProp) {
      // Props updated externally
      setProviderParams(providerParamsProp);
      return;
    }

    const fetchProviderParams = async () => {
      if (!accessToken) return;

      setLoading(true);
      setError(null);

      try {
        const data = await getGuardrailProviderSpecificParams(accessToken);
        setProviderParams(data);

        // Populate dynamic providers from API response
        populateGuardrailProviders(data);
        populateGuardrailProviderMap(data);
      } catch (error) {
        console.error("Error fetching provider params:", error);
        setError(
          i18n.t("guardrails.guardrailProviderFields.loadFailed", {
            defaultValue: "Failed to load provider parameters",
          }),
        );
      } finally {
        setLoading(false);
      }
    };

    // Only fetch if not provided via props
    if (!providerParamsProp) {
      fetchProviderParams();
    }
  }, [accessToken, providerParamsProp]);

  // If no provider is selected, don't render anything
  if (!selectedProvider) {
    return null;
  }

  // Show loading state
  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <UiLoadingSpinner className="size-4" />
        {i18n.t("guardrails.guardrailProviderFields.loadingTip", { defaultValue: "Loading provider parameters..." })}
      </div>
    );
  }

  // Show error state
  if (error) {
    return <div className="text-destructive">{error}</div>;
  }

  // Get the provider key matching the selected provider in the guardrail_provider_map
  const providerKey = guardrail_provider_map[selectedProvider]?.toLowerCase();

  // Get parameters for the selected provider
  const providerFields = providerParams && providerParams[providerKey];

  if (!providerFields || Object.keys(providerFields).length === 0) {
    return (
      <div>
        {i18n.t("guardrails.guardrailProviderFields.noFields", {
          defaultValue: "No configuration fields available for this provider.",
        })}
      </div>
    );
  }

  // Fields to skip for content filter provider (handled in dedicated steps)
  const contentFilterFieldsToSkip = new Set([
    "patterns",
    "blocked_words",
    "blocked_words_file",
    "categories",
    "severity_threshold",
    "pattern_redaction_format",
    "keyword_redaction_tag",
  ]);

  const isContentFilterProvider = shouldRenderContentFilterConfigSettings(selectedProvider);

  // Convert object to array of entries and render fields
  const renderFields = (fields: { [key: string]: ProviderParam }, parentKey = "", parentValue?: unknown) => {
    return Object.entries(fields).map(([fieldKey, field]) => {
      // ":" keeps nested children out of the submitted object graph: nothing binds the parent
      const fullFieldKey = parentKey ? `${parentKey}:${fieldKey}` : fieldKey;
      const fieldValue = parentValue ? readRecord(parentValue, fieldKey) : value?.[fieldKey];
      // Skip ui_friendly_name - it's metadata for the UI dropdown, not a user configuration field
      if (fieldKey === "ui_friendly_name") {
        return null;
      }

      // Skip optional_params - they are handled in a separate step
      if (fieldKey === "optional_params" && field.type === "nested" && field.fields) {
        return null;
      }

      // Skip content filter specific fields when it's a content filter provider (handled in dedicated steps)
      if (isContentFilterProvider && contentFilterFieldsToSkip.has(fieldKey)) {
        return null;
      }

      // Handle other nested fields (like azure/text_moderations optional_params)
      if (field.type === "nested" && field.fields) {
        return (
          <div key={fullFieldKey}>
            <div className="mb-2 font-medium">{providerParamFieldLabel(fieldKey)}</div>
            <FieldGroup className="ml-4 border-l-2 border-border pl-4">
              {renderFields(field.fields, fullFieldKey, fieldValue)}
            </FieldGroup>
          </div>
        );
      }

      const resolvedInitialValue =
        fieldValue !== undefined ? fieldValue : field.default_value ?? (field.type === "percentage" ? 0.5 : undefined);

      const fieldLabel = providerParamFieldLabel(fieldKey);
      const fieldDescription = providerParamDescription(providerKey, fieldKey, field.description);

      return (
        <GuardrailField
          key={fullFieldKey}
          control={control}
          name={fullFieldKey}
          label={fieldDescription === undefined ? fieldLabel : labelWithHint(fieldLabel, fieldDescription)}
          rules={fieldRules(field, fieldKey)}
          defaultValue={resolvedInitialValue}
        >
          {(fieldControl) => (
            <ProviderFieldInput
              descriptor={field}
              fieldKey={fieldKey}
              providerKey={providerKey}
              control={fieldControl}
            />
          )}
        </GuardrailField>
      );
    });
  };

  return <FieldGroup>{renderFields(providerFields)}</FieldGroup>;
};

export default GuardrailProviderFields;
