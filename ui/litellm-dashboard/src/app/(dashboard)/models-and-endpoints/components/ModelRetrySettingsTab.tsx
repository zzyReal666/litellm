import { LoaderCircle } from "lucide-react";
import i18n from "@/lib/i18n";
import React, { useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import NumericalInput from "@/components/shared/numerical_input";
import { MAX_RETRIES, RETRIES_BOUNDS, RETRIES_DIGITS, clampBoundedLimitText } from "@/lib/forms/rateLimitField";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface GlobalRetryPolicyObject {
  [retryPolicyKey: string]: number;
}

interface RetryPolicyObject {
  [key: string]: { [retryPolicyKey: string]: number } | undefined;
}

interface ModelRetrySettingsTabProps {
  selectedModelGroup: string | null;
  setSelectedModelGroup: (selectedModelGroup: string | null) => void;
  availableModelGroups: string[];
  globalRetryPolicy: GlobalRetryPolicyObject | null;
  setGlobalRetryPolicy: React.Dispatch<React.SetStateAction<GlobalRetryPolicyObject | null>>;
  defaultRetry: number;
  modelGroupRetryPolicy: RetryPolicyObject | null;
  setModelGroupRetryPolicy: React.Dispatch<React.SetStateAction<RetryPolicyObject | null>>;
  handleSaveRetrySettings: () => void;
  isSaving?: boolean;
}

const retryPolicyMap: Record<string, string> = {
  "BadRequestError (400)": "BadRequestErrorRetries",
  "AuthenticationError  (401)": "AuthenticationErrorRetries",
  "TimeoutError (408)": "TimeoutErrorRetries",
  "RateLimitError (429)": "RateLimitErrorRetries",
  "ContentPolicyViolationError (400)": "ContentPolicyViolationErrorRetries",
  "InternalServerError (500)": "InternalServerErrorRetries",
  "ServiceUnavailableError (503)": "ServiceUnavailableErrorRetries",
  "NotFoundError (404)": "NotFoundErrorRetries",
  "All other errors": "DefaultRetries",
};

const retryExceptionLabel = (exceptionType: string): string => {
  switch (exceptionType) {
    case "BadRequestError (400)":
      return i18n.t("pages.modelRetrySettings.badRequestError", { defaultValue: "BadRequestError (400)" });
    case "AuthenticationError  (401)":
      return i18n.t("pages.modelRetrySettings.authenticationError", { defaultValue: "AuthenticationError (401)" });
    case "TimeoutError (408)":
      return i18n.t("pages.modelRetrySettings.timeoutError", { defaultValue: "TimeoutError (408)" });
    case "RateLimitError (429)":
      return i18n.t("pages.modelRetrySettings.rateLimitError", { defaultValue: "RateLimitError (429)" });
    case "ContentPolicyViolationError (400)":
      return i18n.t("pages.modelRetrySettings.contentPolicyViolationError", { defaultValue: "ContentPolicyViolationError (400)" });
    case "InternalServerError (500)":
      return i18n.t("pages.modelRetrySettings.internalServerError", { defaultValue: "InternalServerError (500)" });
    case "ServiceUnavailableError (503)":
      return i18n.t("pages.modelRetrySettings.serviceUnavailableError", { defaultValue: "ServiceUnavailableError (503)" });
    case "NotFoundError (404)":
      return i18n.t("pages.modelRetrySettings.notFoundError", { defaultValue: "NotFoundError (404)" });
    case "All other errors":
      return i18n.t("pages.modelRetrySettings.allOtherErrors", { defaultValue: "All other errors" });
    default:
      return exceptionType;
  }
};

const isValidRetryCount = (value: number) =>
  Number.isFinite(value) && Number.isInteger(value) && value >= 0 && value <= MAX_RETRIES;

const ModelRetrySettingsTab = ({
  selectedModelGroup,
  setSelectedModelGroup,
  availableModelGroups,
  globalRetryPolicy,
  setGlobalRetryPolicy,
  defaultRetry,
  modelGroupRetryPolicy,
  setModelGroupRetryPolicy,
  handleSaveRetrySettings,
  isSaving = false,
}: ModelRetrySettingsTabProps) => {
  const { t } = useTranslation();
  const isGlobalScope = selectedModelGroup === "global";
  const scopeItems = [
    { value: "global", label: t("pages.modelRetrySettings.globalDefault", { defaultValue: "Global Default" }) },
    ...availableModelGroups.map((group) => ({ value: group, label: group })),
  ];

  const setGlobalValue = (retryPolicyKey: string, value: number | null) => {
    if (value == null) return;
    setGlobalRetryPolicy((prev) => ({ ...(prev ?? {}), [retryPolicyKey]: value }));
  };

  const setModelOverride = (retryPolicyKey: string, value: number | null) => {
    setModelGroupRetryPolicy((prev) => {
      const groupPolicy = { ...(prev?.[selectedModelGroup!] ?? {}) };
      if (value == null) {
        delete groupPolicy[retryPolicyKey];
      } else {
        groupPolicy[retryPolicyKey] = value;
      }
      return { ...(prev ?? {}), [selectedModelGroup!]: groupPolicy };
    });
  };

  const [invalidInputs, setInvalidInputs] = useState<Record<string, boolean>>({});
  const invalidInputKey = (retryPolicyKey: string) =>
    `${isGlobalScope ? "global" : (selectedModelGroup ?? "")}:${retryPolicyKey}`;

  const setInputInvalid = (retryPolicyKey: string, invalid: boolean) => {
    const key = invalidInputKey(retryPolicyKey);
    setInvalidInputs((prev) => {
      const next = { ...prev };
      if (invalid) {
        next[key] = true;
      } else {
        delete next[key];
      }
      return next;
    });
  };

  const handleRetryCountChange = (retryPolicyKey: string, rawValue: string) => {
    const value = rawValue === "" ? null : Number(rawValue);
    const invalid = value !== null && !isValidRetryCount(value);
    setInputInvalid(retryPolicyKey, invalid);
    if (invalid) return;
    if (isGlobalScope) setGlobalValue(retryPolicyKey, value);
    else setModelOverride(retryPolicyKey, value);
  };

  const handleRetryCountInputChange = (retryPolicyKey: string, event: React.ChangeEvent<HTMLInputElement>) => {
    const text = clampBoundedLimitText(event.currentTarget.value, RETRIES_BOUNDS);
    if (text !== event.currentTarget.value) {
      event.currentTarget.value = text;
    }
    handleRetryCountChange(retryPolicyKey, text);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Label htmlFor="retry-policy-scope">
          {t("pages.modelRetrySettings.retryScopeLabel", { defaultValue: "Retry Policy Scope:" })}
        </Label>
        <div className="w-48">
          <Select
            items={scopeItems}
            value={isGlobalScope ? "global" : selectedModelGroup || availableModelGroups[0]}
            onValueChange={(value) => setSelectedModelGroup(value)}
          >
            <SelectTrigger id="retry-policy-scope" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {scopeItems.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {isGlobalScope ? (
        <div>
          <h2 className="text-lg font-semibold">
            {t("pages.modelRetrySettings.globalRetryPolicyTitle", { defaultValue: "Global Retry Policy" })}
          </h2>
          <p className="text-sm text-muted-foreground">
            {t("pages.modelRetrySettings.globalRetryPolicyDesc", {
              defaultValue: "Default retry settings applied to all model groups unless overridden",
            })}
          </p>
        </div>
      ) : (
        <div>
          <h2 className="text-lg font-semibold">
            {t("pages.modelRetrySettings.modelRetryPolicyTitle", {
              modelGroup: selectedModelGroup,
              defaultValue: "Retry Policy for {{modelGroup}}",
            })}
          </h2>
          <p className="text-sm text-muted-foreground">
            {t("pages.modelRetrySettings.modelRetryPolicyDesc", {
              defaultValue: "Model-specific retry settings. Falls back to global defaults if not set.",
            })}
          </p>
        </div>
      )}
      <table className="w-full">
        <tbody>
          {Object.entries(retryPolicyMap).map(([exceptionType, retryPolicyKey]) => {
            const inheritedValue = globalRetryPolicy?.[retryPolicyKey] ?? defaultRetry;
            const override = isGlobalScope ? undefined : modelGroupRetryPolicy?.[selectedModelGroup!]?.[retryPolicyKey];
            const hasOverride = override != null;

            return (
              <tr key={retryPolicyKey} className="flex items-center justify-between gap-4 border-b py-2 last:border-0">
                <td className="text-sm">
                  <span>{retryExceptionLabel(exceptionType)}</span>
                  {!isGlobalScope && (
                    <span className="ml-2 text-xs text-muted-foreground">
                      {t("pages.modelRetrySettings.globalValue", {
                        value: inheritedValue,
                        defaultValue: "(Global: {{value}})",
                      })}
                    </span>
                  )}
                </td>
                <td className="flex items-center gap-2">
                  <NumericalInput
                    className="w-28"
                    aria-label={t("pages.modelRetrySettings.retryCountLabel", {
                      exceptionType: retryExceptionLabel(exceptionType),
                      defaultValue: "{{exceptionType}} retry count",
                    })}
                    min={0}
                    step={1}
                    maxLength={RETRIES_DIGITS}
                    value={isGlobalScope ? inheritedValue : hasOverride ? override : ""}
                    placeholder={isGlobalScope ? undefined : String(inheritedValue)}
                    onChange={(event: React.ChangeEvent<HTMLInputElement>) => handleRetryCountInputChange(retryPolicyKey, event)}
                  />
                  {!isGlobalScope && hasOverride && (
                    <Button variant="ghost" size="xs" onClick={() => setModelOverride(retryPolicyKey, null)}>
                      {t("common.reset", { defaultValue: "Reset" })}
                    </Button>
                  )}
                  {invalidInputs[invalidInputKey(retryPolicyKey)] && (
                    <span className="text-xs text-destructive" role="alert">
                      {t("pages.modelRetrySettings.retryRange", {
                        defaultValue: "Enter a whole number from 0 to {{max}}",
                        max: MAX_RETRIES,
                      })}
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <Button onClick={handleSaveRetrySettings} disabled={isSaving || Object.keys(invalidInputs).length > 0}>
        {isSaving && <LoaderCircle className="animate-spin" />}
        {t("common.save", { defaultValue: "Save" })}
      </Button>
    </div>
  );
};

export default ModelRetrySettingsTab;
