import { ModelData, ModelInfo } from "@/components/model_dashboard/types";
import i18n from "@/lib/i18n";
import { Badge } from "@/components/ui/badge";
import { formatPerSecondCost } from "@/utils/dataUtils";

type PricingFields = Pick<
  ModelData,
  "input_cost" | "output_cost" | "output_cost_per_second" | "output_cost_per_second_tiers"
> & { model_info?: Pick<ModelInfo, "pricing_overrides"> };

const OVERRIDE_FIELD_LABELS: Record<string, string> = {
  input_cost_per_token: "modelPricingSummary.overrideFields.inputCostPerToken",
  output_cost_per_token: "modelPricingSummary.overrideFields.outputCostPerToken",
  cache_read_input_token_cost: "modelPricingSummary.overrideFields.cacheReadInputTokenCost",
  cache_creation_input_token_cost: "modelPricingSummary.overrideFields.cacheCreationInputTokenCost",
};

const formatOverrideFields = (values: string[]): string =>
  values
    .map((value) => {
      const key = OVERRIDE_FIELD_LABELS[value];
      return key
        ? i18n.t(key, {
            defaultValue: value.replace(/_/g, " "),
          })
        : value;
    })
    .join("、");

function PricingSource({ overrides }: { overrides: string[] | undefined }) {
  if (overrides === undefined) return null;
  if (overrides.length === 0) {
    return (
      <p className="mt-2 text-xs text-muted-foreground">
        {i18n.t("modelPricingSummary.follows-the-model-cost-map", { defaultValue: "Follows the model cost map" })}
      </p>
    );
  }
  return (
    <p className="mt-2 text-xs text-muted-foreground">
      <Badge variant="outline" className="mr-1">
        {i18n.t("modelPricingSummary.custom-pricing", { defaultValue: "Custom pricing" })}
      </Badge>
      {i18n.t("modelPricingSummary.overridesFor", {
        defaultValue: "Overrides the model cost map for {{models}}",
        models: formatOverrideFields(overrides),
      })}
    </p>
  );
}

export function ModelPricingSummary({ model }: { model: PricingFields }) {
  const perSecond = model.output_cost_per_second;
  const hasPerSecond = perSecond != null;
  const showInput = model.input_cost != null && (!hasPerSecond || Number(model.input_cost) > 0);
  const showOutput = model.output_cost != null && (!hasPerSecond || Number(model.output_cost) > 0);

  if (!showInput && !showOutput && !hasPerSecond) {
    return <p className="mt-2 text-sm text-muted-foreground">-</p>;
  }

  return (
    <div className="mt-2">
      {showInput && (
        <p className="text-sm">
          {i18n.t("modelPricingSummary.inputCostPerMillionTokens", {
            defaultValue: "Input: ¥{{cost}}/1M tokens",
            cost: model.input_cost,
          })}
        </p>
      )}
      {showOutput && (
        <p className="text-sm">
          {i18n.t("modelPricingSummary.outputCostPerMillionTokens", {
            defaultValue: "Output: ¥{{cost}}/1M tokens",
            cost: model.output_cost,
          })}
        </p>
      )}
      {hasPerSecond && (
        <p className="text-sm">
          {i18n.t("modelPricingSummary.outputCostPerSecond", {
            defaultValue: "Output: {{cost}}",
            cost: formatPerSecondCost(perSecond),
          })}
        </p>
      )}
      {(model.output_cost_per_second_tiers ?? []).map(({ resolution, cost }) => (
        <p key={resolution} className="text-sm">
          {i18n.t("modelPricingSummary.outputCostPerSecondTier", {
            defaultValue: "Output ({{resolution}}): {{cost}}",
            resolution,
            cost: formatPerSecondCost(cost),
          })}
        </p>
      ))}
      <PricingSource overrides={model.model_info?.pricing_overrides} />
    </div>
  );
}
