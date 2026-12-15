import { describe, expect, it } from "vitest";
import type { KeyResponse } from "../key_team_helpers/key_list";
import { keyEditFormSchema, toKeyEditFormValues, toSubmittedValues } from "./keyEditFormValues";

const parse = (values: Record<string, unknown>) => keyEditFormSchema.safeParse(values);

describe("tpd_limit round trip", () => {
  const keyData = { token: "tok", models: [], rpm_limit: 5, tpd_limit: 250000 } as unknown as KeyResponse;

  it("hydrates the stored daily batch budget into the edit form", () => {
    expect(toKeyEditFormValues(keyData)).toMatchObject({ rpm_limit: 5, tpd_limit: 250000 });
  });

  it("submits tpd_limit next to the minute limits", () => {
    const submitted = toSubmittedValues(toKeyEditFormValues(keyData), { canViewPolicies: true, canViewPrompts: true });
    expect(submitted).toMatchObject({ rpm_limit: 5, tpd_limit: 250000 });
  });

  it("submits null when the operator cleared tpd_limit", () => {
    const submitted = toSubmittedValues(
      { ...toKeyEditFormValues(keyData), tpd_limit: null },
      { canViewPolicies: true, canViewPrompts: true },
    );
    expect(submitted.tpd_limit).toBeNull();
  });
});

describe("keyEditFormSchema", () => {
  it("accepts an empty form", () => {
    expect(parse({}).success).toBe(true);
  });

  it("rejects a fractional estimated output tokens value", () => {
    expect(parse({ default_estimated_output_tokens: "12.5" }).success).toBe(false);
  });

  it("rejects a zero or negative estimated output tokens value", () => {
    expect(parse({ default_estimated_output_tokens: "-5" }).success).toBe(false);
    expect(parse({ default_estimated_output_tokens: 0 }).success).toBe(false);
  });

  it("accepts a blank or absent estimated output tokens value", () => {
    expect(parse({ default_estimated_output_tokens: "" }).success).toBe(true);
    expect(parse({ default_estimated_output_tokens: null }).success).toBe(true);
  });

  it("rejects a per-model estimate that is not a JSON object of positive integers", () => {
    expect(parse({ default_estimated_output_tokens_per_model: "not json" }).success).toBe(false);
    expect(parse({ default_estimated_output_tokens_per_model: '{"gpt-4": 0}' }).success).toBe(false);
  });

  it("accepts a per-model estimate that is a JSON object of positive integers", () => {
    expect(parse({ default_estimated_output_tokens_per_model: '{"gpt-4": 4096}' }).success).toBe(true);
  });
});

describe("keyEditFormSchema bounded numeric limits", () => {
  const LIMIT_CASES = [
    ["tpm_limit", 10_000_000_000, 10_000_000_001],
    ["rpm_limit", 1_000_000, 1_000_001],
    ["max_parallel_requests", 100_000, 100_001],
  ] as const;

  it.each(LIMIT_CASES)("accepts %s at its maximum and rejects one above it", (field, max, over) => {
    expect(parse({ [field]: max }).success).toBe(true);
    expect(parse({ [field]: String(max) }).success).toBe(true);
    expect(parse({ [field]: over }).success).toBe(false);
    expect(parse({ [field]: String(over) }).success).toBe(false);
  });

  it.each(LIMIT_CASES)("rejects negative or fractional %s", (field) => {
    expect(parse({ [field]: -1 }).success).toBe(false);
    expect(parse({ [field]: "1.5" }).success).toBe(false);
  });

  it.each(LIMIT_CASES)("accepts a blank %s as unlimited", (field) => {
    expect(parse({ [field]: "" }).success).toBe(true);
    expect(parse({ [field]: null }).success).toBe(true);
  });

  it.each([
    ["model_tpm_limit", 10_000_000_000, 10_000_000_001],
    ["model_rpm_limit", 1_000_000, 1_000_001],
  ] as const)("bounds every value of %s by its own limit", (field, max, over) => {
    expect(parse({ [field]: `{"gpt-4": ${max}}` }).success).toBe(true);
    expect(parse({ [field]: `{"gpt-4": ${over}}` }).success).toBe(false);
    expect(parse({ [field]: `{"gpt-4": 100, "claude": ${over}}` }).success).toBe(false);
  });

  it("rejects per-model limits that are not a JSON object of numbers", () => {
    expect(parse({ model_tpm_limit: '{"gpt-4": 100}' }).success).toBe(true);
    expect(parse({ model_tpm_limit: '{"gpt-4": "100"}' }).success).toBe(false);
    expect(parse({ model_tpm_limit: '{"gpt-4": [100]}' }).success).toBe(false);
    expect(parse({ model_tpm_limit: '{"gpt-4": "1e5"}' }).success).toBe(false);
    expect(parse({ model_tpm_limit: '{"gpt-4": true}' }).success).toBe(false);
    expect(parse({ model_tpm_limit: "not json" }).success).toBe(false);
    expect(parse({ model_tpm_limit: "[1, 2]" }).success).toBe(false);
    expect(parse({ model_rpm_limit: '{"gpt-4": "many"}' }).success).toBe(false);
    expect(parse({ model_rpm_limit: '{"gpt-4": -1}' }).success).toBe(false);
  });

  it("accepts an empty per-model limit map", () => {
    expect(parse({ model_tpm_limit: "", model_rpm_limit: "{}" }).success).toBe(true);
  });
});

describe("key metadata rate limit fields round trip", () => {
  const keyData = {
    token: "tok",
    models: [],
    metadata: {
      tpm_limit_type: "guaranteed_throughput",
      rpm_limit_type: "best_effort_throughput",
      model_tpm_limit: { "gpt-4": 123 },
      model_rpm_limit: { "gpt-4": 45 },
    },
  } as unknown as KeyResponse;

  it("hydrates rate limit types and per-model limits the API stores in metadata", () => {
    expect(toKeyEditFormValues(keyData)).toMatchObject({
      tpm_limit_type: "guaranteed_throughput",
      rpm_limit_type: "best_effort_throughput",
      model_tpm_limit: '{"gpt-4":123}',
      model_rpm_limit: '{"gpt-4":45}',
    });
  });

  it("resubmits the hydrated values so reopening and saving keeps them", () => {
    const submitted = toSubmittedValues(toKeyEditFormValues(keyData), { canViewPolicies: true, canViewPrompts: true });
    expect(submitted).toMatchObject({
      tpm_limit_type: "guaranteed_throughput",
      rpm_limit_type: "best_effort_throughput",
      model_tpm_limit: '{"gpt-4":123}',
      model_rpm_limit: '{"gpt-4":45}',
    });
  });

  it("still reads the older top-level shape", () => {
    const legacy = {
      token: "tok",
      models: [],
      tpm_limit_type: "dynamic",
      model_tpm_limit: '{"claude": 5}',
    } as unknown as KeyResponse;
    expect(toKeyEditFormValues(legacy)).toMatchObject({
      tpm_limit_type: "dynamic",
      model_tpm_limit: '{"claude": 5}',
    });
  });
});
