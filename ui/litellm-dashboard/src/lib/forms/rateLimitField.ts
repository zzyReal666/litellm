import { z } from "zod";

export const MAX_RATE_LIMIT: number = 1_000_000_000;
export const MAX_AMOUNT: number = 1_000_000_000;
export const MAX_LIMIT_DIGITS: number = 10;
export const MAX_AMOUNT_DECIMALS: number = 6;
export const MAX_ALIAS_LENGTH: number = 64;

export const MAX_MODEL_PRICE = 1000;
export const MAX_MODEL_PRICE_DIGITS = 4;
export const MAX_TIMEOUT_SECONDS = 1000;
export const TIMEOUT_DIGITS = 4;

export const MAX_TPM_LIMIT = 10_000_000_000;
export const MAX_RPM_LIMIT = 1_000_000;
export const MAX_PARALLEL_REQUESTS = 100_000;
export const MAX_RETRIES = 100;

export const TPM_LIMIT_DIGITS = 11;
export const RPM_LIMIT_DIGITS = 7;
export const PARALLEL_REQUESTS_DIGITS = 6;
export const RETRIES_DIGITS = 3;

export interface LimitBounds {
  readonly max: number;
  readonly maxDigits: number;
  readonly messageKey: string;
  readonly defaultMessage: string;
}

export const TPM_BOUNDS: LimitBounds = {
  max: MAX_TPM_LIMIT,
  maxDigits: TPM_LIMIT_DIGITS,
  messageKey: "validation.tpmRange",
  defaultMessage: "Enter a whole number from 0 to {{max}}, or leave empty for unlimited",
};

export const RPM_BOUNDS: LimitBounds = {
  max: MAX_RPM_LIMIT,
  maxDigits: RPM_LIMIT_DIGITS,
  messageKey: "validation.rpmRange",
  defaultMessage: "Enter a whole number from 0 to {{max}}, or leave empty for unlimited",
};

export const PARALLEL_REQUESTS_BOUNDS: LimitBounds = {
  max: MAX_PARALLEL_REQUESTS,
  maxDigits: PARALLEL_REQUESTS_DIGITS,
  messageKey: "validation.parallelRequestsRange",
  defaultMessage: "Enter a whole number from 0 to {{max}} for max parallel requests, or leave empty for unlimited",
};

export const RETRIES_BOUNDS: LimitBounds = {
  max: MAX_RETRIES,
  maxDigits: RETRIES_DIGITS,
  messageKey: "validation.retriesRange",
  defaultMessage: "Enter a whole number from 0 to {{max}} retries, or leave empty for the default",
};

type TranslateOptions = { readonly defaultValue?: string; readonly max?: number };
type Translate = (key: string, options?: TranslateOptions) => string;
type TranslateSource = Translate | { readonly t: Translate };

const toTranslate = (source: TranslateSource): Translate =>
  typeof source === "function" ? source : (key, options) => source.t(key, options);

const rateLimitMessage = (source: TranslateSource): string =>
  toTranslate(source)("validation.rateLimitWholeNumber", {
    defaultValue: "Enter a whole number from 0 to {{max}}",
    max: MAX_RATE_LIMIT,
  });

const amountMessage = (source: TranslateSource): string =>
  toTranslate(source)("validation.amountRange", {
    defaultValue: "Enter an amount from 0 to {{max}} with at most six decimals",
    max: MAX_AMOUNT,
  });

const isBlank = (value: unknown): boolean => value === null || value === undefined || String(value).trim() === "";

const integerDigitsOf = (value: string): number => (value.split(".")[0] ?? "").replace(/[^0-9]/g, "").length;

const decimalDigitsOf = (value: string): number => {
  const [, decimals] = value.split(".");
  return decimals === undefined ? 0 : decimals.replace(/[^0-9]/g, "").length;
};

// Keeps what the user typed inside the field itself: a native number input
// ignores maxLength, so an over-long limit has to be rejected at the edge.
// Malformed input is left untouched so the validator can report it instead of
// silently rewriting the number the user meant to enter.
const INTEGER_ONLY = /^\d*$/;
const AMOUNT_SHAPE = /^\d*(\.\d*)?$/;

export const clampRateLimitText = (value: string): string =>
  INTEGER_ONLY.test(value) ? value.slice(0, MAX_LIMIT_DIGITS) : value;

export const clampAmountText = (value: string): string => {
  if (!AMOUNT_SHAPE.test(value)) {
    return value;
  }
  const [integerPartRaw, decimalsRaw] = value.split(".");
  const integerPart = (integerPartRaw ?? "").slice(0, MAX_LIMIT_DIGITS);
  if (decimalsRaw === undefined) {
    return integerPart;
  }
  const decimals = decimalsRaw.slice(0, MAX_AMOUNT_DECIMALS);
  return decimals.length > 0 ? `${integerPart}.${decimals}` : integerPart;
};

export const isValidRateLimitValue = (value: unknown): boolean => {
  if (isBlank(value)) {
    return true;
  }
  const text = String(value).trim();
  if (integerDigitsOf(text) > MAX_LIMIT_DIGITS || decimalDigitsOf(text) > 0) {
    return false;
  }
  const numeric = Number(text);
  return Number.isFinite(numeric) && Number.isInteger(numeric) && numeric >= 0 && numeric <= MAX_RATE_LIMIT;
};

const boundedLimitMessage = (source: TranslateSource, bounds: LimitBounds): string =>
  toTranslate(source)(bounds.messageKey, {
    defaultValue: bounds.defaultMessage,
    max: bounds.max,
  });

export const isValidBoundedLimitValue = (value: unknown, bounds: LimitBounds): boolean => {
  if (isBlank(value)) {
    return true;
  }
  const text = String(value).trim();
  if (integerDigitsOf(text) > bounds.maxDigits || decimalDigitsOf(text) > 0) {
    return false;
  }
  const numeric = Number(text);
  return Number.isFinite(numeric) && Number.isInteger(numeric) && numeric >= 0 && numeric <= bounds.max;
};

export const clampBoundedLimitText = (value: string, bounds: LimitBounds): string =>
  INTEGER_ONLY.test(value) ? value.slice(0, bounds.maxDigits) : value;

export const boundedLimitInputField = (source: TranslateSource, bounds: LimitBounds) => {
  const message = boundedLimitMessage(source, bounds);
  return z
    .union([z.string(), z.number()])
    .nullish()
    .refine((value) => isValidBoundedLimitValue(value, bounds), { message });
};

export const boundedLimitValidator =
  (source: TranslateSource, bounds: LimitBounds) =>
  (value: unknown): true | string =>
    isValidBoundedLimitValue(value, bounds) ? true : boundedLimitMessage(source, bounds);

export const isValidModelPriceValue = (value: unknown): boolean => {
  if (isBlank(value)) {
    return true;
  }
  const text = String(value).trim();
  if (!/^\d+(\.\d{1,6})?$/.test(text) || integerDigitsOf(text) > MAX_MODEL_PRICE_DIGITS) {
    return false;
  }
  const numeric = Number(text);
  return Number.isFinite(numeric) && numeric >= 0 && numeric <= MAX_MODEL_PRICE;
};

export const clampModelPriceText = (value: string): string => {
  if (!AMOUNT_SHAPE.test(value)) {
    return value;
  }
  const [integerPartRaw, decimalsRaw] = value.split(".");
  const integerPart = (integerPartRaw ?? "").slice(0, MAX_MODEL_PRICE_DIGITS);
  if (decimalsRaw === undefined) {
    return integerPart;
  }
  const decimals = decimalsRaw.slice(0, MAX_AMOUNT_DECIMALS);
  return decimals.length > 0 ? `${integerPart}.${decimals}` : integerPart;
};

export const isValidTimeoutValue = (value: unknown): boolean => {
  if (isBlank(value)) {
    return true;
  }
  const text = String(value).trim();
  if (integerDigitsOf(text) > TIMEOUT_DIGITS || decimalDigitsOf(text) > 0) {
    return false;
  }
  const numeric = Number(text);
  return Number.isFinite(numeric) && Number.isInteger(numeric) && numeric >= 0 && numeric <= MAX_TIMEOUT_SECONDS;
};

export const clampTimeoutText = (value: string): string =>
  INTEGER_ONLY.test(value) ? value.slice(0, TIMEOUT_DIGITS) : value;

export const modelPriceInputField = (source: TranslateSource) => {
  const message = toTranslate(source)("validation.modelPriceRange", {
    defaultValue: "Enter an amount from 0 to {{max}} with at most six decimals, or leave empty for unlimited",
    max: MAX_MODEL_PRICE,
  });
  return z
    .union([z.string(), z.number()])
    .nullish()
    .refine((value) => isValidModelPriceValue(value), { message });
};

export const timeoutInputField = (source: TranslateSource) => {
  const message = toTranslate(source)("validation.timeoutRange", {
    defaultValue: "Enter whole seconds from 0 to {{max}}, or leave empty for the default",
    max: MAX_TIMEOUT_SECONDS,
  });
  return z
    .union([z.string(), z.number()])
    .nullish()
    .refine((value) => isValidTimeoutValue(value), { message });
};

export const isValidAmountValue = (value: unknown): boolean => {
  if (isBlank(value)) {
    return true;
  }
  const text = String(value).trim();
  if (!/^\d+(\.\d{1,6})?$/.test(text)) {
    return false;
  }
  if (integerDigitsOf(text) > MAX_LIMIT_DIGITS) {
    return false;
  }
  const numeric = Number(text);
  return Number.isFinite(numeric) && numeric >= 0 && numeric <= MAX_AMOUNT;
};

const normalizeNumberish = (value: string | number | null | undefined): number | null | undefined => {
  if (value === undefined) {
    return undefined;
  }
  if (value === null || isBlank(value)) {
    return null;
  }
  return Number(value);
};

export const rateLimitField = (source: TranslateSource) => {
  const message = rateLimitMessage(source);
  return z
    .union([z.string(), z.number()])
    .nullish()
    .transform((value) => normalizeNumberish(value))
    .pipe(
      z.number({ error: message }).int(message).nonnegative(message).max(MAX_RATE_LIMIT, message).nullable().optional(),
    );
};

export const rateLimitInputField = (source: TranslateSource) => {
  const message = rateLimitMessage(source);
  return z
    .union([z.string(), z.number()])
    .nullish()
    .refine((value) => isValidRateLimitValue(value), { message });
};

export const boundedAmountField = (source: TranslateSource) => {
  const message = amountMessage(source);
  return z
    .union([z.string(), z.number()])
    .nullish()
    .transform((value) => normalizeNumberish(value))
    .pipe(
      z
        .number({ error: message })
        .nonnegative(message)
        .max(MAX_AMOUNT, message)
        .refine((value) => Number.isFinite(value) && /^\d+(\.\d{1,6})?$/.test(String(value)), { message })
        .nullable()
        .optional(),
    );
};

export const boundedAmountInputField = (source: TranslateSource) => {
  const message = amountMessage(source);
  return z
    .union([z.string(), z.number()])
    .nullish()
    .refine((value) => isValidAmountValue(value), { message });
};

export const rateLimitValidator =
  (source: TranslateSource) =>
  (value: unknown): true | string =>
    isValidRateLimitValue(value) ? true : rateLimitMessage(source);

export const amountValidator =
  (source: TranslateSource) =>
  (value: unknown): true | string =>
    isValidAmountValue(value) ? true : amountMessage(source);
