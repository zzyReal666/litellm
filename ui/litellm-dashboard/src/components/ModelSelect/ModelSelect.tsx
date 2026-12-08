import { ProxyModel, useAllProxyModels } from "@/app/(dashboard)/hooks/models/useModels";
import i18n from "@/lib/i18n";
import { useOrganization } from "@/app/(dashboard)/hooks/organizations/useOrganizations";
import { useTeam } from "@/app/(dashboard)/hooks/teams/useTeams";
import { useCurrentUser } from "@/app/(dashboard)/hooks/users/useCurrentUser";
import {
  Combobox,
  ComboboxChip,
  ComboboxClear,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxCollection,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxItem,
  ComboboxLabel,
  ComboboxList,
  ComboboxValue,
  useComboboxAnchor,
} from "@/components/ui/combobox";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import type { Team } from "@/components/key_team_helpers/key_list";
import { modelLabel } from "@/lib/modelLabels";
import { splitWildcardModels } from "./modelUtils";

export const MODEL_SENTINEL_OPTIONS = [{ value: "all-proxy-models" }, { value: "no-default-models" }] as const;

const MAX_VISIBLE_MODEL_CHIPS = 5;

export interface ModelSelectProps {
  id?: string;
  teamID?: string;
  organizationID?: string;
  options?: {
    includeUserModels?: boolean;
    showAllTeamModelsOption?: boolean;
    showAllProxyModelsOverride?: boolean;
    includeSpecialOptions?: boolean;
  };
  context: "team" | "organization" | "user" | "global";
  dataTestId?: string;
  value?: string[];
  onChange: (values: string[]) => void;
  style?: React.CSSProperties;
}

type ModelOption = {
  label: string;
  value: string;
  disabled?: boolean;
};

type ModelOptionGroup = {
  label: string;
  items: ModelOption[];
};

type FilterContextArgs = {
  allProxyModels: string[];
  organizationID?: string;
  organizationModels?: string[];
  userModels?: string[];
  options?: ModelSelectProps["options"];
};

const isUncappedModelCeiling = (organizationModels: string[]) =>
  organizationModels.length === 0 || organizationModels.includes("all-proxy-models");

// useTeam seeds from the team list, which omits organization_models; /team/info is the only source of the org ceiling.
const isAwaitingOrganizationModels = (team: Team | undefined, isFetchingTeam: boolean) =>
  isFetchingTeam && team !== undefined && team.organization_models === undefined;

const contextFilters: Record<ModelSelectProps["context"], (args: FilterContextArgs) => string[]> = {
  user: ({ allProxyModels, userModels, options }) => {
    if (!userModels) return [];
    if (options?.includeUserModels) return userModels;
    return [];
  },

  team: ({ allProxyModels, organizationID, organizationModels }) => {
    if (organizationModels === undefined) return organizationID ? [] : allProxyModels;
    if (isUncappedModelCeiling(organizationModels)) return allProxyModels;
    return allProxyModels.filter((model) => organizationModels.includes(model));
  },

  organization: ({ allProxyModels }) => {
    return allProxyModels;
  },

  global: ({ allProxyModels }) => {
    return allProxyModels;
  },
};

const filterModels = (
  allProxyModels: ProxyModel[],
  ctx: ModelSelectProps,
  extra: { organizationModels?: string[]; userModels?: string[] },
): string[] => {
  const deduplicatedProxyModels = Array.from(new Map(allProxyModels.map((m) => [m.id, m])).values()).map(
    (model) => model.id,
  );
  if (ctx.options?.showAllProxyModelsOverride) return deduplicatedProxyModels;

  const filterFn = contextFilters[ctx.context];
  if (!filterFn) return [];

  const filterArgs: FilterContextArgs = {
    allProxyModels: deduplicatedProxyModels,
    organizationID: ctx.organizationID,
    ...extra,
    options: ctx.options,
  };
  return filterFn(filterArgs);
};

const isOfferedListKnown = (
  proxyModelsLoaded: boolean,
  context: ModelSelectProps["context"],
  organizationID: string | undefined,
  organizationModels: string[] | undefined,
) => proxyModelsLoaded && !(context === "team" && organizationID !== undefined && organizationModels === undefined);

const unavailableGroups = (
  selectedOptions: ModelOption[],
  offeredByValue: Map<string, ModelOption>,
  offeredListKnown: boolean,
): ModelOptionGroup[] => {
  if (!offeredListKnown) return [];
  const items = selectedOptions.filter((option) => !offeredByValue.has(option.value));
  if (items.length === 0) return [];
  return [{ label: i18n.t("modelSelect.modelSelect.unavailable", { defaultValue: "Unavailable" }), items }];
};

export const ModelSelect = (props: ModelSelectProps) => {
  const anchor = useComboboxAnchor();
  const { id, teamID, organizationID, options, context, dataTestId, value = [], onChange, style } = props;
  const { showAllProxyModelsOverride, includeSpecialOptions } = options || {};
  const { data: allProxyModels, isLoading: isLoadingAllProxyModels } = useAllProxyModels();
  const { data: team, isLoading: isLoadingTeam, isFetching: isFetchingTeam } = useTeam(teamID);
  const { data: organization, isLoading: isLoadingOrganization } = useOrganization(organizationID);
  const { data: currentUser, isLoading: isCurrentUserLoading } = useCurrentUser();

  const isSpecialOption = (value: string) => MODEL_SENTINEL_OPTIONS.some((sv) => sv.value === value);
  const hasSpecialOptionSelected = value.some(isSpecialOption);
  const isTeamPending = isLoadingTeam || isAwaitingOrganizationModels(team, isFetchingTeam);
  const isLoading = isLoadingAllProxyModels || isTeamPending || isLoadingOrganization || isCurrentUserLoading;
  // The org's ceiling rides on /team/info, which a team admin may read; /organization/info 403s for them.
  const organizationModels = team?.organization_models ?? organization?.models;
  const organizationHasAllProxyModels = organizationModels !== undefined && isUncappedModelCeiling(organizationModels);
  const shouldShowAllProxyModels =
    showAllProxyModelsOverride || (organizationHasAllProxyModels && includeSpecialOptions) || context === "global";

  if (isLoading) {
    return <Skeleton className="h-9 w-full" />;
  }

  const handleChange = (selected: ModelOption[]) => {
    const values = selected.map((option) => option.value);
    const addedSpecialValues = values.filter((v) => isSpecialOption(v) && !value.includes(v));
    const addedSpecial = addedSpecialValues[addedSpecialValues.length - 1];

    onChange(addedSpecial === undefined ? values : [addedSpecial]);
  };

  const filteredModels = filterModels(allProxyModels?.data ?? [], props, {
    organizationModels,
    userModels: currentUser?.models,
  });

  const { wildcard, regular } = splitWildcardModels(filteredModels);

  const offeredGroups: ModelOptionGroup[] = [
    ...(includeSpecialOptions
      ? [
          {
            label: i18n.t("modelSelect.modelSelect.specialOptions", { defaultValue: "Special Options" }),
            items: [
              ...(shouldShowAllProxyModels
                ? [
                    {
                      label: modelLabel("all-proxy-models"),
                      value: "all-proxy-models",
                      disabled: value.length > 0 && value.some((v) => isSpecialOption(v) && v !== "all-proxy-models"),
                    },
                  ]
                : []),
              {
                label: modelLabel("no-default-models"),
                value: "no-default-models",
                disabled: value.length > 0 && value.some((v) => isSpecialOption(v) && v !== "no-default-models"),
              },
            ],
          },
        ]
      : []),
    ...(wildcard.length > 0
      ? [
          {
            label: i18n.t("modelSelect.modelSelect.wildcardOptions", { defaultValue: "Wildcard Options" }),
            items: wildcard.map((model) => ({
              label: modelLabel(model),
              value: model,
              disabled: hasSpecialOptionSelected,
            })),
          },
        ]
      : []),
    {
      label: i18n.t("modelSelect.modelSelect.models", { defaultValue: "Models" }),
      items: regular.map((model) => ({
        label: model,
        value: model,
        disabled: hasSpecialOptionSelected,
      })),
    },
  ];

  const offeredByValue = new Map(offeredGroups.flatMap((group) => group.items).map((option) => [option.value, option]));
  const selectedOptions = value.map((v) => offeredByValue.get(v) ?? { label: modelLabel(v), value: v });
  const groups: ModelOptionGroup[] = [
    ...unavailableGroups(
      selectedOptions,
      offeredByValue,
      isOfferedListKnown(allProxyModels !== undefined, context, organizationID, organizationModels),
    ),
    ...offeredGroups,
  ];
  const overflowOptions = selectedOptions.slice(MAX_VISIBLE_MODEL_CHIPS);

  return (
    <TooltipProvider>
      <Combobox
        multiple
        items={groups}
        value={selectedOptions}
        onValueChange={handleChange}
        isItemEqualToValue={(option: ModelOption, selected: ModelOption) => option.value === selected.value}
        itemToStringLabel={(option: ModelOption) => option.label}
      >
        <ComboboxChips render={<div ref={anchor} />} data-testid={dataTestId} style={style} className="w-full">
          <ComboboxValue>
            {(selected: ModelOption[]) => (
              <>
                {selected.slice(0, MAX_VISIBLE_MODEL_CHIPS).map((option) => (
                  <ComboboxChip key={option.value} aria-label={option.label}>
                    {option.label}
                  </ComboboxChip>
                ))}
                {overflowOptions.length > 0 && (
                  <Tooltip>
                    <TooltipTrigger render={<span className="px-1 text-xs text-muted-foreground" />}>
                      {i18n.t("modelSelect.modelSelect.moreModels", {
                        count: overflowOptions.length,
                        defaultValue: "+{{count}} more",
                      })}
                    </TooltipTrigger>
                    <TooltipContent>{overflowOptions.map((option) => option.label).join(", ")}</TooltipContent>
                  </Tooltip>
                )}
              </>
            )}
          </ComboboxValue>
          <ComboboxChipsInput
            id={id}
            placeholder={i18n.t("modelSelect.select-models", { defaultValue: "Select Models" })}
            aria-label={i18n.t("modelSelect.select-models-2", { defaultValue: "Select Models" })}
            className="min-w-24"
          />
          {value.length > 0 && (
            <ComboboxClear
              className="ml-auto self-center"
              aria-label={i18n.t("modelSelect.clearAll", { defaultValue: "Clear all models" })}
              onClick={() => onChange([])}
            />
          )}
        </ComboboxChips>
        <ComboboxContent anchor={anchor}>
          <ComboboxEmpty>{i18n.t("modelSelect.no-models-found", { defaultValue: "No models found" })}</ComboboxEmpty>
          <ComboboxList>
            {(group: ModelOptionGroup) => (
              <ComboboxGroup key={group.label} items={group.items}>
                <ComboboxLabel>{group.label}</ComboboxLabel>
                <ComboboxCollection>
                  {(option: ModelOption) => (
                    <ComboboxItem key={option.value} value={option} disabled={option.disabled}>
                      <span className="min-w-0 break-words">{option.label}</span>
                    </ComboboxItem>
                  )}
                </ComboboxCollection>
              </ComboboxGroup>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
    </TooltipProvider>
  );
};
