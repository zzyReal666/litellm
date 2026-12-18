import i18n from "@/lib/i18n";

const RATE_LIMIT_ALLOCATION =
  /Allocated (TPM|RPM) limit=(\d+) \+ (Key|Team) \1 limit=(\d+) is greater than (team|organization) \1 limit=(\d+)/i;

const entityLabel = (entity: string): string =>
  entity.toLowerCase() === "organization"
    ? i18n.t("apiErrors.entities.organization", { defaultValue: "organization" })
    : i18n.t("apiErrors.entities.team", { defaultValue: "team" });

const ownerLabel = (owner: string): string =>
  owner.toLowerCase() === "team"
    ? i18n.t("apiErrors.owners.team", { defaultValue: "team" })
    : i18n.t("apiErrors.owners.key", { defaultValue: "key" });

export const localizeBackendMessage = (text: string): string => {
  const match = text.match(RATE_LIMIT_ALLOCATION);
  if (match === null) return text;

  const metric = match[1].toUpperCase();
  const allocated = Number(match[2]);
  const requested = Number(match[4]);
  const total = allocated + requested;
  const limit = Number(match[6]);
  const entity = entityLabel(match[5]);
  return i18n.t("apiErrors.rateLimitAllocationExceeded", {
    defaultValue:
      "The {{owner}} {{metric}} limit is above the {{entity}} limit: allocated {{allocated}} plus this {{owner}} {{requested}} totals {{total}}, while the {{entity}} {{metric}} limit is {{limit}}, an overage of {{over}}. Lower the allocation on other keys or raise the {{entity}} limit.",
    owner: ownerLabel(match[3]),
    metric,
    allocated,
    requested,
    total,
    entity,
    limit,
    over: total - limit,
  });
};
