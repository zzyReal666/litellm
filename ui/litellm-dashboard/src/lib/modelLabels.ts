import i18n from "@/lib/i18n";

const SENTINEL_MODEL_LABELS: Readonly<Record<string, { key: string; defaultValue: string }>> = {
  "all-proxy-models": { key: "modelLabels.allProxyModels", defaultValue: "All Proxy Models" },
  "no-default-models": { key: "modelLabels.noDefaultModels", defaultValue: "No Default Models" },
  "all-team-models": { key: "modelLabels.allTeamModels", defaultValue: "All Team Models" },
};

const WILDCARD_SUFFIX = "/*";

const capitalize = (value: string): string => value.charAt(0).toUpperCase() + value.slice(1);

export const modelLabel = (model: string): string => {
  const sentinel = SENTINEL_MODEL_LABELS[model];
  if (sentinel !== undefined) {
    return i18n.t(sentinel.key, { defaultValue: sentinel.defaultValue });
  }
  if (model.endsWith(WILDCARD_SUFFIX)) {
    const provider = model.slice(0, -WILDCARD_SUFFIX.length);
    return i18n.t("modelLabels.allProviderModels", {
      provider: capitalize(provider),
      defaultValue: "All {{provider}} models",
    });
  }
  return model;
};
