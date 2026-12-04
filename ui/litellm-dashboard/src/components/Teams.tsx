import { useTranslation } from "react-i18next";
import i18n from "@/lib/i18n";
import { Page, PageTabs, PageTabsList, PageTabsTrigger } from "@/components/shared/Page";
import { useOrganizations } from "@/app/(dashboard)/hooks/organizations/useOrganizations";
import useCan from "@/app/(dashboard)/hooks/useCan";
import AvailableTeamsPanel from "@/components/team/AvailableTeamsPanel";
import TeamInfoView from "@/components/team/TeamInfo";
import TeamSSOSettings from "@/components/TeamSSOSettings";
import { isProxyAdminRole } from "@/utils/roles";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input as UIInput } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { FormField } from "@/components/shared/form/FormField";
import { SearchSelect } from "@/components/shared/SearchSelect";
import { labelWithDocsHint, labelWithHint } from "@/components/shared/form/LabelWithHint";
import { useZodForm } from "@/lib/forms/useZodForm";
import { TagsInput } from "@/app/(dashboard)/guardrails/_components/content_filter/TagsInput";
import { TabsContent } from "@/components/ui/tabs";
import { ChevronDown, Plus, Users } from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
import { z } from "zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { PageHeader, PageHeaderControls, PageHeaderDescription, PageHeaderTitle } from "@/components/shared/PageHeader";
import { ToolbarSeparator } from "@/components/shared/ToolbarSeparator";
import { Button as UIButton } from "@/components/ui/button";
import { teamsTableKeys } from "@/app/(dashboard)/hooks/teams/useTeams";
import { parseAsString, useQueryState } from "nuqs";
import { TeamsTable } from "./TeamsPage/TeamsTable";
import AccessGroupSelector from "./common_components/AccessGroupSelector";
import MetadataKeyValueFields, {
  metadataPairsSchema,
  metadataPairsToObject,
} from "./common_components/MetadataKeyValueFields";
import { useTeamMetadataSchema } from "@/app/(dashboard)/hooks/teams/useTeamMetadataSchema";
import PassThroughRoutesSelector from "./common_components/PassThroughRoutesSelector";
import AgentSelector from "./agent_management/AgentSelector";
import ModelAliasManager from "./common_components/ModelAliasManager";
import PremiumLoggingSettings from "./common_components/PremiumLoggingSettings";
import RouterSettingsAccordion, { RouterSettingsAccordionValue } from "./common_components/RouterSettingsAccordion";
import { fetchAvailableModelsForTeamOrKey } from "./key_team_helpers/fetch_available_models_team_key";
import type { Team } from "./key_team_helpers/key_list";
import MCPServerSelector from "./mcp_server_management/MCPServerSelector";
import MCPToolPermissions from "./mcp_server_management/MCPToolPermissions";
import { toast } from "@/lib/toast";
import { extractProxyErrorMessage } from "@/lib/http/client";
import BudgetDurationDropdown, {
  getBudgetDurationLabel,
  NEVER_RESETS_BUDGET_DURATION,
} from "./common_components/budget_duration_dropdown";
import { Organization, getDefaultTeamSettings, getGuardrailsList, getPoliciesList, teamDeleteCall } from "./networking";
import NumericalInput from "./shared/numerical_input";
import { ModelMaxBudget, ModelMaxBudgetField } from "./key_team_helpers/ModelMaxBudgetEditor";
import VectorStoreSelector from "./vector_store_management/VectorStoreSelector";
import SearchToolSelector from "./search_tools/SearchToolSelector";
import SkillSelector from "./skills/SkillSelector";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface TeamProps {
  accessToken: string | null;
  userID: string | null;
  userRole: string | null;
  premiumUser?: boolean;
}

import DeleteResourceModal from "./common_components/DeleteResourceModal";
import { teamCreateCall } from "./networking";
import {
  boundedAmountInputField,
  isValidAmountValue,
  MAX_AMOUNT_DECIMALS,
  MAX_LIMIT_DIGITS,
  rateLimitInputField,
} from "@/lib/forms/rateLimitField";
import { normalizeTeamModelSelection } from "./team/teamModelAccess";
import { ModelSelect } from "./ModelSelect/ModelSelect";

const SUPPRESSED_BY_DESCRIPTION = "";

const teamCreateFieldsSchema = z.object({
  team_alias: z
    .string()
    .trim()
    .min(1, i18n.t("teams.teamNameRequired", { defaultValue: "Please enter a team name" }))
    .max(255, i18n.t("teams.teamNameTooLong", { defaultValue: "Team name must be 255 characters or fewer" })),
  organization_id: z.string().nullish(),
  models: z.array(z.string()).optional(),
  max_budget: boundedAmountInputField(i18n),
  budget_duration: z.string().nullish(),
  tpm_limit: rateLimitInputField(i18n),
  rpm_limit: rateLimitInputField(i18n),
  tpd_limit: rateLimitInputField(i18n),
  metadata: metadataPairsSchema.optional(),
  team_id: z.string().optional(),
  team_member_budget: z
    .number()
    .optional()
    .refine((value) => value === undefined || isValidAmountValue(value), {
      message: i18n.t("validation.amountRange", {
        defaultValue: "Enter an amount from 0 to 1000000000 with at most two decimals, or leave empty for unlimited",
      }),
    }),
  team_member_key_duration: z.string().optional(),
  team_member_rpm_limit: rateLimitInputField(i18n),
  team_member_tpm_limit: rateLimitInputField(i18n),
  secret_manager_settings: z.string().optional(),
  guardrails: z.array(z.string()).optional(),
  disable_global_guardrails: z.boolean().optional(),
  policies: z.array(z.string()).optional(),
  access_group_ids: z.array(z.string()).optional(),
  allowed_vector_store_ids: z.array(z.string()).optional(),
  allowed_passthrough_routes: z.array(z.string()).optional(),
  allowed_mcp_servers_and_groups: z
    .object({
      servers: z.array(z.string()),
      accessGroups: z.array(z.string()),
      toolsets: z.array(z.string()).optional(),
    })
    .optional(),
  mcp_tool_permissions: z.record(z.string(), z.array(z.string())).optional(),
  allowed_agents_and_groups: z.object({ agents: z.array(z.string()), accessGroups: z.array(z.string()) }).optional(),
  object_permission_search_tools: z.array(z.string()).optional(),
  object_permission_skills: z.array(z.string()).optional(),
});

type TeamCreateFormValues = z.infer<typeof teamCreateFieldsSchema>;

type TeamCreateNumberField =
  | "max_budget"
  | "team_member_budget"
  | "tpm_limit"
  | "rpm_limit"
  | "tpd_limit"
  | "team_member_tpm_limit"
  | "team_member_rpm_limit";

const EMPTY_TEAM_CREATE_VALUES: TeamCreateFormValues = {
  team_alias: "",
  organization_id: null,
  models: [],
  max_budget: undefined,
  budget_duration: undefined,
  tpm_limit: undefined,
  rpm_limit: undefined,
  tpd_limit: undefined,
  metadata: [],
  team_id: undefined,
  team_member_budget: undefined,
  team_member_key_duration: undefined,
  team_member_rpm_limit: undefined,
  team_member_tpm_limit: undefined,
  secret_manager_settings: undefined,
  guardrails: undefined,
  disable_global_guardrails: undefined,
  policies: undefined,
  access_group_ids: undefined,
  allowed_vector_store_ids: undefined,
  allowed_passthrough_routes: undefined,
  allowed_mcp_servers_and_groups: undefined,
  mcp_tool_permissions: {},
  allowed_agents_and_groups: undefined,
  object_permission_search_tools: undefined,
  object_permission_skills: undefined,
};

const ADDITIONAL_SETTINGS_FIELDS = [
  "team_id",
  "team_member_budget",
  "team_member_key_duration",
  "team_member_rpm_limit",
  "team_member_tpm_limit",
  "secret_manager_settings",
  "guardrails",
  "disable_global_guardrails",
  "policies",
  "access_group_ids",
  "allowed_vector_store_ids",
  "allowed_passthrough_routes",
] as const;
const MCP_SETTINGS_FIELDS = ["allowed_mcp_servers_and_groups", "mcp_tool_permissions"] as const;
const AGENT_SETTINGS_FIELDS = ["allowed_agents_and_groups"] as const;
const SEARCH_TOOL_SETTINGS_FIELDS = ["object_permission_search_tools"] as const;
const SKILL_SETTINGS_FIELDS = ["object_permission_skills"] as const;

const isParsableJson = (value: string | undefined): boolean => {
  if (!value) {
    return true;
  }
  try {
    JSON.parse(value);
    return true;
  } catch {
    return false;
  }
};

const canCreateOrManageTeams = (
  userRole: string | null,
  userID: string | null,
  organizations: Organization[] | null,
): boolean => {
  // Admin role always has permission
  if (userRole === "Admin") {
    return true;
  }

  // Check if user is an org_admin in any organization
  if (organizations && userID) {
    return organizations.some((org) =>
      org.members?.some((member) => member.user_id === userID && member.user_role === "org_admin"),
    );
  }

  return false;
};

const getAdminOrganizations = (
  userRole: string | null,
  userID: string | null,
  organizations: Organization[] | null,
): Organization[] => {
  // Global Admin can see all organizations
  if (userRole === "Admin") {
    return organizations || [];
  }

  // Org Admin can only see organizations they're an admin for
  if (organizations && userID) {
    return organizations.filter((org) =>
      org.members?.some((member) => member.user_id === userID && member.user_role === "org_admin"),
    );
  }

  return [];
};

const requiredLabel = (label: React.ReactNode): React.ReactNode => (
  <>
    {label}
    <span aria-hidden="true" className="ml-0.5 text-destructive">
      *
    </span>
  </>
);

// @deprecated
const Teams: React.FC<TeamProps> = ({ accessToken, userID, userRole, premiumUser = false }) => {
  const { t } = useTranslation();
  const { data: organizationsData } = useOrganizations();
  const organizations = organizationsData ?? null;
  const { data: teamMetadataSchemaFields = [], isLoading: isTeamMetadataSchemaLoading } = useTeamMetadataSchema();
  const queryClient = useQueryClient();
  const refreshTeams = () => queryClient.invalidateQueries({ queryKey: teamsTableKeys.all });
  const [currentOrg] = useState<Organization | null>(null);

  const isOrgAdmin = userRole !== "Admin";
  const [additionalSettingsOpen, setAdditionalSettingsOpen] = useState(false);
  const [mcpSettingsOpen, setMcpSettingsOpen] = useState(false);
  const [agentSettingsOpen, setAgentSettingsOpen] = useState(false);
  const [searchToolSettingsOpen, setSearchToolSettingsOpen] = useState(false);
  const [skillSettingsOpen, setSkillSettingsOpen] = useState(false);

  const adminOrgs = useMemo(
    () => getAdminOrganizations(userRole, userID, organizations),
    [userRole, userID, organizations],
  );

  const teamCreateSchema = useMemo(
    () =>
      teamCreateFieldsSchema.superRefine((values, ctx) => {
        if (isOrgAdmin && !values.organization_id) {
          ctx.addIssue({ code: "custom", message: SUPPRESSED_BY_DESCRIPTION, path: ["organization_id"] });
        }
        const organizationIsStillPickable =
          values.organization_id == null ||
          organizations == null ||
          adminOrgs.some((org) => org.organization_id === values.organization_id);
        if (!organizationIsStillPickable) {
          ctx.addIssue({
            code: "custom",
            message: t("oldTeams.form.organizationNoLongerAvailable", {
              defaultValue: "You can no longer create teams in this organization",
            }),
            path: ["organization_id"],
          });
        }
        if (additionalSettingsOpen && !isParsableJson(values.secret_manager_settings)) {
          ctx.addIssue({ code: "custom", message: SUPPRESSED_BY_DESCRIPTION, path: ["secret_manager_settings"] });
        }
        const numericFields: Array<{ key: keyof TeamCreateFormValues; label: string }> = [
          { key: "max_budget", label: t("teams.maxBudgetFieldLabel", { defaultValue: "Max Budget" }) },
          { key: "tpm_limit", label: t("teams.tpmFieldLabel", { defaultValue: "TPM Limit" }) },
          { key: "rpm_limit", label: t("teams.rpmFieldLabel", { defaultValue: "RPM Limit" }) },
          { key: "tpd_limit", label: t("teams.tpdFieldLabel", { defaultValue: "TPD Limit" }) },
          {
            key: "team_member_budget",
            label: t("teams.teamMemberBudgetFieldLabel", { defaultValue: "Team Member Budget" }),
          },
          {
            key: "team_member_rpm_limit",
            label: t("teams.teamMemberRpmFieldLabel", { defaultValue: "Team Member RPM Limit" }),
          },
          {
            key: "team_member_tpm_limit",
            label: t("teams.teamMemberTpmFieldLabel", { defaultValue: "Team Member TPM Limit" }),
          },
        ];
        for (const field of numericFields) {
          const raw = values[field.key];
          if (raw === undefined || raw === null || String(raw).trim() === "") {
            continue;
          }
          const parsed = Number(raw);
          if (!Number.isFinite(parsed)) {
            ctx.addIssue({
              code: "custom",
              message: t("teams.numericFieldInvalid", {
                field: field.label,
                defaultValue: "{{field}} must be a number",
              }),
              path: [field.key],
            });
          } else if (parsed < 0) {
            ctx.addIssue({
              code: "custom",
              message: t("teams.numericFieldNegative", {
                field: field.label,
                defaultValue: "{{field}} must be 0 or greater",
              }),
              path: [field.key],
            });
          }
        }
        if (
          values.budget_duration &&
          values.budget_duration !== NEVER_RESETS_BUDGET_DURATION &&
          !/^\d+[smhdw]$|^\d+mo$/.test(values.budget_duration)
        ) {
          ctx.addIssue({
            code: "custom",
            message: t("teams.budgetDurationFormat", {
              defaultValue: 'Use a duration like "30d", "12h", or "1mo"',
            }),
            path: ["budget_duration"],
          });
        }
      }),
    [isOrgAdmin, additionalSettingsOpen, adminOrgs, organizations],
  );

  const form = useZodForm(teamCreateSchema, { defaultValues: EMPTY_TEAM_CREATE_VALUES });

  const revalidateField = (name: TeamCreateNumberField) => {
    window.setTimeout(() => {
      void form.trigger(name);
    }, 0);
  };

  const watchedOrganizationId = form.watch("organization_id");
  const watchedMcpSelection = form.watch("allowed_mcp_servers_and_groups");
  const watchedToolPermissions = form.watch("mcp_tool_permissions");

  const [selectedTeam, setSelectedTeam] = useState<Team | null>(null);
  const [selectedTeamId, setSelectedTeamId] = useQueryState("team", parseAsString.withOptions({ history: "push" }));
  const [editTeam, setEditTeam] = useState<boolean>(false);

  const [isTeamModalVisible, setIsTeamModalVisible] = useState(false);
  const [userModels, setUserModels] = useState<string[]>([]);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [teamToDelete, setTeamToDelete] = useState<Team | null>(null);
  const [isTeamDeleting, setIsTeamDeleting] = useState(false);
  // Add this state near the other useState declarations
  const [guardrailsList, setGuardrailsList] = useState<string[]>([]);
  const canViewPolicies = useCan("viewPolicies");
  const [policiesList, setPoliciesList] = useState<string[]>([]);
  const [loggingSettings, setLoggingSettings] = useState<any[]>([]);
  const [modelAliases, setModelAliases] = useState<{ [key: string]: string }>({});
  const [modelMaxBudget, setModelMaxBudget] = useState<ModelMaxBudget>({});
  const [routerSettings, setRouterSettings] = useState<RouterSettingsAccordionValue | null>(null);
  const [routerSettingsKey, setRouterSettingsKey] = useState<number>(0);

  const { data: defaultTeamSettings } = useQuery({
    queryKey: ["defaultTeamSettings"],
    queryFn: () => getDefaultTeamSettings(accessToken as string),
    enabled: isTeamModalVisible && accessToken != null,
    retry: false,
    staleTime: 60_000,
  });
  const defaultBudgetDuration: string | undefined = defaultTeamSettings?.values?.budget_duration ?? undefined;
  const budgetDurationPlaceholder = defaultBudgetDuration
    ? i18n.t("teams.defaultBudgetDurationPlaceholder", {
        defaultValue: "Default: {{label}} ({{value}})",
        label: getBudgetDurationLabel(defaultBudgetDuration),
        value: defaultBudgetDuration,
      })
    : i18n.t("teams.noDefaultBudgetDuration", { defaultValue: "n/a" });

  // Add this useEffect to fetch guardrails
  useEffect(() => {
    const fetchGuardrails = async () => {
      try {
        if (accessToken == null) {
          return;
        }

        const response = await getGuardrailsList(accessToken);
        const guardrailNames = response.guardrails.map((g: { guardrail_name: string }) => g.guardrail_name);
        setGuardrailsList(guardrailNames);
      } catch (error) {
        console.error("Failed to fetch guardrails:", error);
      }
    };

    const fetchPolicies = async () => {
      try {
        if (accessToken == null) {
          return;
        }

        const response = await getPoliciesList(accessToken);
        const policyNames = response.policies.map((p: { policy_name: string }) => p.policy_name);
        setPoliciesList(policyNames);
      } catch (error) {
        console.error("Failed to fetch policies:", error);
      }
    };

    fetchGuardrails();
    if (canViewPolicies) fetchPolicies();
  }, [accessToken, canViewPolicies]);

  const openCreateTeamModal = () => {
    // Org admins must scope a team to an org, so with exactly one we preselect it.
    // Proxy admins can create org-less teams, so the field stays optional regardless of org count.
    if (isOrgAdmin && adminOrgs.length === 1) {
      form.setValue("organization_id", adminOrgs[0].organization_id);
    }
    setIsTeamModalVisible(true);
  };

  const selectCreateTeamOrganization = (
    next: string | null,
    currentOrganizationId: string | null,
    onChange: (organizationId: string | null) => void,
  ) => {
    const nextOrganizationId = next;
    if (nextOrganizationId === currentOrganizationId) return;
    onChange(nextOrganizationId);
    form.setValue("models", []);
  };

  const resetCreateForm = () => {
    form.reset(EMPTY_TEAM_CREATE_VALUES);
    setAdditionalSettingsOpen(false);
    setMcpSettingsOpen(false);
    setAgentSettingsOpen(false);
    setSearchToolSettingsOpen(false);
    setLoggingSettings([]);
    setModelAliases({});
    setModelMaxBudget({});
    setRouterSettings(null);
    setRouterSettingsKey((prev) => prev + 1);
  };

  const handleCancel = () => {
    setIsTeamModalVisible(false);
    resetCreateForm();
  };

  const handleDelete = async (team: Team) => {
    // Set the team to delete and open the confirmation modal
    setTeamToDelete(team);
    setIsDeleteModalOpen(true);
  };

  const confirmDelete = async () => {
    if (teamToDelete == null || accessToken == null) {
      return;
    }

    try {
      setIsTeamDeleting(true);
      await teamDeleteCall(accessToken, teamToDelete.team_id);
      await refreshTeams();
      toast.success(t("oldTeams.teamDeletedSuccess", { defaultValue: "Team deleted successfully" }));
    } catch (error) {
      toast.fromError("Error deleting the team: " + error);
    } finally {
      setIsTeamDeleting(false);
      setIsDeleteModalOpen(false);
      setTeamToDelete(null);
    }
  };

  const cancelDelete = () => {
    setIsDeleteModalOpen(false);
    setTeamToDelete(null);
  };

  useEffect(() => {
    const fetchUserModels = async () => {
      try {
        if (userID === null || userRole === null || accessToken === null) {
          return;
        }
        const models = await fetchAvailableModelsForTeamOrKey(userID, userRole, accessToken);
        if (models) {
          setUserModels(models);
        }
      } catch (error) {
        console.error("Error fetching user models:", error);
      }
    };

    fetchUserModels();
  }, [accessToken, userID, userRole]);

  const handleCreate = async (formValues: Record<string, any>) => {
    try {
      if (accessToken != null) {
        let organizationId = formValues?.organization_id || currentOrg?.organization_id;
        if (organizationId === "" || typeof organizationId !== "string") {
          formValues.organization_id = null;
        } else {
          formValues.organization_id = organizationId.trim();
        }

        if (formValues.budget_duration === NEVER_RESETS_BUDGET_DURATION) {
          formValues.budget_duration = null;
        }

        const metadataObject = {
          ...metadataPairsToObject(formValues.metadata),
          ...(loggingSettings.length > 0 ? { logging: loggingSettings.filter((config) => config.callback_name) } : {}),
        };
        formValues.metadata = Object.keys(metadataObject).length > 0 ? JSON.stringify(metadataObject) : undefined;

        if (formValues.secret_manager_settings) {
          if (typeof formValues.secret_manager_settings === "string") {
            if (formValues.secret_manager_settings.trim() === "") {
              delete formValues.secret_manager_settings;
            } else {
              try {
                formValues.secret_manager_settings = JSON.parse(formValues.secret_manager_settings);
              } catch (e) {
                throw new Error("Failed to parse secret manager settings: " + e);
              }
            }
          }
        }

        const hasSearchTools =
          Array.isArray(formValues.object_permission_search_tools) &&
          formValues.object_permission_search_tools.length > 0;

        if (
          (formValues.allowed_vector_store_ids && formValues.allowed_vector_store_ids.length > 0) ||
          (formValues.allowed_mcp_servers_and_groups &&
            (formValues.allowed_mcp_servers_and_groups.servers?.length > 0 ||
              formValues.allowed_mcp_servers_and_groups.accessGroups?.length > 0 ||
              formValues.allowed_mcp_servers_and_groups.toolsets?.length > 0 ||
              formValues.allowed_mcp_servers_and_groups.toolPermissions))
        ) {
          if (!formValues.object_permission) {
            formValues.object_permission = {};
          }
          if (formValues.allowed_vector_store_ids && formValues.allowed_vector_store_ids.length > 0) {
            formValues.object_permission.vector_stores = formValues.allowed_vector_store_ids;
            delete formValues.allowed_vector_store_ids;
          }
          if (formValues.allowed_mcp_servers_and_groups) {
            const { servers, accessGroups, toolsets } = formValues.allowed_mcp_servers_and_groups;
            if (servers && servers.length > 0) {
              formValues.object_permission.mcp_servers = servers;
            }
            if (accessGroups && accessGroups.length > 0) {
              formValues.object_permission.mcp_access_groups = accessGroups;
            }
            if (toolsets && toolsets.length > 0) {
              formValues.object_permission.mcp_toolsets = toolsets;
            }
            delete formValues.allowed_mcp_servers_and_groups;
          }

          if (formValues.mcp_tool_permissions && Object.keys(formValues.mcp_tool_permissions).length > 0) {
            formValues.object_permission.mcp_tool_permissions = formValues.mcp_tool_permissions;
            delete formValues.mcp_tool_permissions;
          }
        }

        // Transform allowed_mcp_access_groups into object_permission
        if (formValues.allowed_mcp_access_groups && formValues.allowed_mcp_access_groups.length > 0) {
          if (!formValues.object_permission) {
            formValues.object_permission = {};
          }
          formValues.object_permission.mcp_access_groups = formValues.allowed_mcp_access_groups;
          delete formValues.allowed_mcp_access_groups;
        }

        // Handle agent permissions
        if (formValues.allowed_agents_and_groups) {
          const { agents, accessGroups } = formValues.allowed_agents_and_groups;
          if (!formValues.object_permission) {
            formValues.object_permission = {};
          }
          if (agents && agents.length > 0) {
            formValues.object_permission.agents = agents;
          }
          if (accessGroups && accessGroups.length > 0) {
            formValues.object_permission.agent_access_groups = accessGroups;
          }
          delete formValues.allowed_agents_and_groups;
        }

        if (hasSearchTools) {
          if (!formValues.object_permission) {
            formValues.object_permission = {};
          }
          formValues.object_permission.search_tools = formValues.object_permission_search_tools;
          delete formValues.object_permission_search_tools;
        }

        if (Array.isArray(formValues.object_permission_skills) && formValues.object_permission_skills.length > 0) {
          if (!formValues.object_permission) {
            formValues.object_permission = {};
          }
          formValues.object_permission.skills = formValues.object_permission_skills;
        }
        delete formValues.object_permission_skills;

        // Add model_aliases if any are defined
        if (Object.keys(modelAliases).length > 0) {
          formValues.model_aliases = modelAliases;
        }

        if (Object.keys(modelMaxBudget).length > 0) {
          formValues.model_max_budget = modelMaxBudget;
        }

        // Add router_settings if any are defined
        if (routerSettings?.router_settings) {
          // Only include router_settings if it has at least one non-null value
          const hasValues = Object.values(routerSettings.router_settings).some(
            (value) => value !== null && value !== undefined && value !== "",
          );
          if (hasValues) {
            formValues.router_settings = routerSettings.router_settings;
          }
        }

        await teamCreateCall(accessToken, { ...formValues, models: normalizeTeamModelSelection(formValues.models) });
        toast.success(t("oldTeams.teamCreatedSuccess", { defaultValue: "Team created" }));
        await refreshTeams();
        resetCreateForm();
        setIsTeamModalVisible(false);
      }
    } catch (error) {
      console.error("Error creating the team:", error);
      toast.fromError("Error creating the team: " + extractProxyErrorMessage(error));
    }
  };

  const mountedCreateValues = (values: TeamCreateFormValues): Record<string, unknown> => {
    const unmounted = new Set<string>([
      ...(additionalSettingsOpen ? [] : ADDITIONAL_SETTINGS_FIELDS),
      ...(additionalSettingsOpen && canViewPolicies ? [] : ["policies"]),
      ...(mcpSettingsOpen ? [] : MCP_SETTINGS_FIELDS),
      ...(agentSettingsOpen ? [] : AGENT_SETTINGS_FIELDS),
      ...(searchToolSettingsOpen ? [] : SEARCH_TOOL_SETTINGS_FIELDS),
      ...(skillSettingsOpen ? [] : SKILL_SETTINGS_FIELDS),
    ]);
    return Object.fromEntries(Object.entries(values).filter(([key]) => !unmounted.has(key)));
  };

  const onCreateSubmit = (values: TeamCreateFormValues) => handleCreate(mountedCreateValues(values));

  const focusFirstInvalidField = (errors: Record<string, unknown>) => {
    const firstField = Object.keys(errors)[0];
    if (firstField) {
      form.setFocus(firstField as keyof TeamCreateFormValues);
    }
  };

  const is_team_admin = (team: any) => {
    if (team == null || team.members_with_roles == null) {
      return false;
    }
    for (let i = 0; i < team.members_with_roles.length; i++) {
      let member = team.members_with_roles[i];
      if (member.user_id == userID && member.role == "admin") {
        return true;
      }
    }
    return false;
  };

  const tabItems = [
    {
      key: "your-teams",
      label: t("oldTeams.tabs.yourTeams", { defaultValue: "Your Teams" }),
      className: "flex min-h-0 flex-1 flex-col",
      children: (
        <>
          <TeamsTable
            userRole={userRole}
            userID={userID}
            onSelectTeam={(team) => {
              setSelectedTeam(team);
              void setSelectedTeamId(team.team_id);
              setEditTeam(false);
            }}
            onEditTeam={(team) => {
              setSelectedTeam(team);
              void setSelectedTeamId(team.team_id);
              setEditTeam(true);
            }}
            onDeleteTeam={handleDelete}
          />

          <DeleteResourceModal
            isOpen={isDeleteModalOpen}
            title={t("oldTeams.deleteModal.title", { defaultValue: "Delete Team?" })}
            alertMessage={(() => {
              const deleteKeyCount = teamToDelete?.keys_count ?? teamToDelete?.keys?.length ?? 0;
              return deleteKeyCount === 0
                ? undefined
                : `Warning: This team has ${deleteKeyCount} keys associated with it. Deleting the team will also delete all associated keys, along with any models created for this team. This action is irreversible.`;
            })()}
            message={t("oldTeams.deleteModal.message", {
              defaultValue:
                "Are you sure you want to delete this team, all its keys, and any models created for it? This action cannot be undone.",
            })}
            resourceInformationTitle={t("oldTeams.deleteModal.resourceInformationTitle", {
              defaultValue: "Team Information",
            })}
            resourceInformation={[
              {
                label: t("oldTeams.form.teamId", { defaultValue: "Team ID" }),
                value: teamToDelete?.team_id,
                code: true,
              },
              { label: t("oldTeams.form.teamName", { defaultValue: "Team Name" }), value: teamToDelete?.team_alias },
              {
                label: t("oldTeams.deleteModal.labelKeys", { defaultValue: "Keys" }),
                value: teamToDelete?.keys_count ?? teamToDelete?.keys?.length ?? 0,
              },
              {
                label: t("oldTeams.deleteModal.labelMembers", { defaultValue: "Members" }),
                value: teamToDelete?.members_with_roles?.length,
              },
            ]}
            requiredConfirmation={teamToDelete?.team_alias}
            onCancel={cancelDelete}
            onOk={confirmDelete}
            confirmLoading={isTeamDeleting}
          />
        </>
      ),
    },
    {
      key: "available-teams",
      label: t("oldTeams.tabs.availableTeams", { defaultValue: "Available Teams" }),
      className: "min-h-0 flex-1 overflow-y-auto",
      children: <AvailableTeamsPanel accessToken={accessToken} userID={userID} />,
    },
    ...(isProxyAdminRole(userRole || "")
      ? [
          {
            key: "default-settings",
            label: t("oldTeams.tabs.defaultTeamSettings", { defaultValue: "Default Team Settings" }),
            className: "min-h-0 flex-1 overflow-y-auto",
            children: <TeamSSOSettings accessToken={accessToken} userID={userID || ""} userRole={userRole || ""} />,
          },
        ]
      : []),
  ];

  return (
    <Page className={selectedTeamId ? undefined : "h-full"}>
      {selectedTeamId ? (
        <TeamInfoView
          teamId={selectedTeamId}
          onUpdate={() => {
            refreshTeams();
          }}
          onClose={() => {
            setSelectedTeam(null);
            void setSelectedTeamId(null);
            setEditTeam(false);
          }}
          accessToken={accessToken}
          is_team_admin={is_team_admin(selectedTeam?.team_id === selectedTeamId ? selectedTeam : null)}
          is_proxy_admin={userRole == "Admin"}
          userModels={userModels}
          editTeam={editTeam}
          premiumUser={premiumUser}
        />
      ) : (
        <PageTabs defaultValue={tabItems[0].key}>
          <PageHeader>
            <PageHeaderTitle>
              <Users />
              {t("oldTeams.pageTitle", { defaultValue: "Teams" })}
            </PageHeaderTitle>
            <PageHeaderDescription>
              {t("oldTeams.pageSubtitle", {
                defaultValue: "Manage teams, members, and their access to models and budgets",
              })}
            </PageHeaderDescription>
            <PageHeaderControls>
              <PageTabsList>
                {canCreateOrManageTeams(userRole, userID, organizations) && (
                  <>
                    <UIButton onClick={openCreateTeamModal} data-testid="create-team-button">
                      <Plus className="size-4" />
                      {t("oldTeams.createTeam", { defaultValue: "Create Team" })}
                    </UIButton>
                    <ToolbarSeparator className="mx-0 h-6" />
                  </>
                )}
                {tabItems.map((item) => (
                  <PageTabsTrigger key={item.key} value={item.key}>
                    {item.label}
                  </PageTabsTrigger>
                ))}
              </PageTabsList>
            </PageHeaderControls>
          </PageHeader>
          {tabItems.map((item) => (
            <TabsContent key={item.key} value={item.key} className={item.className}>
              {item.children}
            </TabsContent>
          ))}
        </PageTabs>
      )}

      {canCreateOrManageTeams(userRole, userID, organizations) && (
        <Dialog open={isTeamModalVisible} onOpenChange={(open) => !open && handleCancel()}>
          <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-[1000px]">
            <DialogHeader>
              <DialogTitle>{t("oldTeams.createTeam", { defaultValue: "Create Team" })}</DialogTitle>
            </DialogHeader>
            <TooltipProvider>
              <form onSubmit={form.handleSubmit(onCreateSubmit, focusFirstInvalidField)}>
                <FieldGroup>
                  <FormField
                    control={form.control}
                    name="team_alias"
                    label={requiredLabel(t("oldTeams.form.teamName", { defaultValue: "Team Name" }))}
                    description={t("teams.teamNameHint", {
                      defaultValue: "Required. Use a name your team members will recognize.",
                    })}
                  >
                    {({ ref, value, ...field }) => (
                      <UIInput
                        {...field}
                        ref={ref}
                        value={value ?? ""}
                        placeholder={t("teams.teamNamePlaceholder", { defaultValue: "e.g., Platform Engineering" })}
                        data-testid="team-name-input"
                      />
                    )}
                  </FormField>
                  {(() => {
                    const isSingleOrg = adminOrgs.length === 1;
                    const hasNoOrgs = adminOrgs.length === 0;
                    const soleOrganizationId = isSingleOrg ? adminOrgs[0].organization_id ?? null : null;

                    return (
                      <>
                        <FormField
                          control={form.control}
                          name="organization_id"
                          className="mt-8"
                          label={
                            isOrgAdmin
                              ? requiredLabel(
                                  labelWithDocsHint(
                                    i18n.t("teams.organizationLabel", { defaultValue: "Organization" }),
                                    i18n.t("teams.organizationHint", {
                                      defaultValue:
                                        "Organizations can have multiple teams. Learn more about the user management hierarchy",
                                    }),
                                  ),
                                )
                              : labelWithDocsHint(
                                  i18n.t("teams.organizationLabel", { defaultValue: "Organization" }),
                                  i18n.t("teams.organizationHint", {
                                    defaultValue:
                                      "Organizations can have multiple teams. Learn more about the user management hierarchy",
                                  }),
                                )
                          }
                          description={
                            isOrgAdmin && isSingleOrg
                              ? i18n.t("teams.onlyCreateInOrgHint", {
                                  defaultValue: "You can only create teams within this organization",
                                })
                              : isOrgAdmin
                                ? t("common.required", { defaultValue: "Required" })
                                : undefined
                          }
                        >
                          {({ id, value, onChange }) => (
                            <SearchSelect
                              inputId={id}
                              value={value ?? ""}
                              options={adminOrgs.map((org) => ({
                                value: org.organization_id ?? "",
                                label: org.organization_alias ?? "",
                                sublabel: org.organization_id ?? "",
                              }))}
                              disabled={isOrgAdmin && soleOrganizationId !== null && value === soleOrganizationId}
                              allowClear={!isOrgAdmin}
                              placeholder={
                                hasNoOrgs
                                  ? t("oldTeams.form.noOrganizationsAvailable", {
                                      defaultValue: "No organizations available",
                                    })
                                  : t("teams.selectOrganizationPlaceholder", {
                                      defaultValue: "Search or select an Organization",
                                    })
                              }
                              emptyText={t("oldTeams.form.noOrganizationsAvailable", {
                                defaultValue: "No organizations available",
                              })}
                              onValueChange={(next) => selectCreateTeamOrganization(next, value ?? null, onChange)}
                            />
                          )}
                        </FormField>

                        {isOrgAdmin && !isSingleOrg && adminOrgs.length > 1 && (
                          <div className="mb-8 rounded-md border border-info/20 bg-info/10 p-4">
                            <span className="text-sm text-info">
                              {i18n.t("teams.please-select-an-organization-to-create-a-te", {
                                defaultValue:
                                  "Please select an organization to create a team for. You can only create teams within organizations where you are an admin.",
                              })}
                            </span>
                          </div>
                        )}
                      </>
                    );
                  })()}
                  <FormField
                    control={form.control}
                    name="models"
                    label={labelWithHint(
                      i18n.t("teams.modelsLabel", { defaultValue: "Models" }),
                      i18n.t("teams.modelsHint", {
                        defaultValue:
                          "These are the models that your selected team has access to. Leave empty to grant no models directly, e.g. when the team gets its models from access groups",
                      }),
                    )}
                  >
                    {({ id, value, onChange }) => (
                      <ModelSelect
                        id={id}
                        value={value ?? []}
                        onChange={onChange}
                        organizationID={watchedOrganizationId ?? undefined}
                        options={{
                          includeSpecialOptions: true,
                          showAllProxyModelsOverride: !watchedOrganizationId,
                        }}
                        context="team"
                        dataTestId="create-team-models-select"
                      />
                    )}
                  </FormField>

                  <FormField
                    control={form.control}
                    name="max_budget"
                    label={i18n.t("teams.max-budget-cny", { defaultValue: "Max Budget (CNY)" })}
                    description={t("teams.maxBudgetHint", {
                      defaultValue: "Leave empty for no budget limit. Spend is capped at this amount per reset period.",
                    })}
                  >
                    {({ ref, value, onChange, ...field }) => (
                      <NumericalInput
                        {...field}
                        ref={ref}
                        value={value ?? ""}
                        step={0.01}
                        precision={2}
                        width={200}
                        maxLength={MAX_LIMIT_DIGITS}
                        maxDecimals={MAX_AMOUNT_DECIMALS}
                        onChange={(event: React.ChangeEvent<HTMLInputElement>) => {
                          onChange(event);
                          revalidateField("max_budget");
                        }}
                      />
                    )}
                  </FormField>
                  <FormField
                    control={form.control}
                    name="budget_duration"
                    className="mt-8"
                    label={t("oldTeams.form.resetBudget", { defaultValue: "Reset Budget" })}
                    description={t("teams.budgetDurationHint", {
                      defaultValue: "How often the team's spend counter resets. Leave empty to use the server default.",
                    })}
                  >
                    {({ id, value, onChange }) => (
                      <BudgetDurationDropdown
                        id={id}
                        showNeverResets
                        placeholder={budgetDurationPlaceholder}
                        value={value}
                        onChange={(next) => onChange(next ?? undefined)}
                      />
                    )}
                  </FormField>
                  <ModelMaxBudgetField
                    key={`model-max-budget-${routerSettingsKey}`}
                    premiumUser={premiumUser}
                    value={modelMaxBudget}
                    onChange={setModelMaxBudget}
                    availableModels={userModels}
                    hint={t("oldTeams.form.modelMaxBudgetHint", {
                      defaultValue:
                        "Cap this team's spend on individual models, each with its own reset window. Every key on the team shares the cap unless the key sets its own budget for that model.",
                    })}
                  />
                  <FormField
                    control={form.control}
                    name="tpm_limit"
                    label={t("oldTeams.form.tpmLimit", { defaultValue: "Tokens per minute Limit (TPM)" })}
                    description={t("teams.tpmHint", {
                      defaultValue: "Leave empty for no limit. Applies to every request made by the team each minute.",
                    })}
                  >
                    {({ ref, value, onChange, ...field }) => (
                      <NumericalInput
                        {...field}
                        ref={ref}
                        value={value ?? ""}
                        step={1}
                        width={400}
                        maxLength={MAX_LIMIT_DIGITS}
                        onChange={(event: React.ChangeEvent<HTMLInputElement>) => {
                          onChange(event);
                          revalidateField("tpm_limit");
                        }}
                      />
                    )}
                  </FormField>
                  <FormField
                    control={form.control}
                    name="rpm_limit"
                    label={t("oldTeams.form.rpmLimit", { defaultValue: "Requests per minute Limit (RPM)" })}
                    description={t("teams.rpmHint", {
                      defaultValue: "Leave empty for no limit. Applies to every request made by the team each minute.",
                    })}
                  >
                    {({ ref, value, onChange, ...field }) => (
                      <NumericalInput
                        {...field}
                        ref={ref}
                        value={value ?? ""}
                        step={1}
                        width={400}
                        maxLength={MAX_LIMIT_DIGITS}
                        onChange={(event: React.ChangeEvent<HTMLInputElement>) => {
                          onChange(event);
                          revalidateField("rpm_limit");
                        }}
                      />
                    )}
                  </FormField>
                  <FormField
                    control={form.control}
                    name="tpd_limit"
                    label={labelWithHint(
                      t("teams.tpdLabel", { defaultValue: "Tokens per day Limit (TPD)" }),
                      t("teams.tpdHint", {
                        defaultValue:
                          "Daily token budget for batch submissions (/v1/batches). When set, batch input files are charged against this 24h window instead of the team's TPM/RPM limits. Online requests keep using TPM/RPM.",
                      }),
                    )}
                  >
                    {({ ref, value, onChange, ...field }) => (
                      <NumericalInput
                        {...field}
                        ref={ref}
                        value={value ?? ""}
                        step={1}
                        width={400}
                        maxLength={MAX_LIMIT_DIGITS}
                        onChange={(event: React.ChangeEvent<HTMLInputElement>) => {
                          onChange(event);
                          revalidateField("tpd_limit");
                        }}
                      />
                    )}
                  </FormField>
                  <Field>
                    <FieldLabel>{t("oldTeams.form.metadata", { defaultValue: "Metadata" })}</FieldLabel>
                    <MetadataKeyValueFields
                      control={form.control}
                      getValues={form.getValues}
                      name="metadata"
                      schemaFields={teamMetadataSchemaFields}
                      schemaLoading={isTeamMetadataSchemaLoading}
                    />
                    <FieldDescription>
                      {t("teams.metadataValuesHelp", {
                        defaultValue:
                          'Values are saved as text. Enter JSON for typed values, e.g. 3, true, or {"region": "us"}.',
                      })}
                    </FieldDescription>
                  </Field>

                  <Collapsible
                    open={additionalSettingsOpen}
                    onOpenChange={setAdditionalSettingsOpen}
                    className="mt-20 mb-8 overflow-hidden rounded-lg border"
                  >
                    <CollapsibleTrigger className="group/section flex w-full items-center justify-between px-4 py-3 text-left">
                      <b>{t("oldTeams.accordions.additionalSettings", { defaultValue: "Additional Settings" })}</b>
                      <ChevronDown className="size-5 shrink-0 text-muted-foreground transition-transform group-data-[panel-open]/section:rotate-180" />
                    </CollapsibleTrigger>
                    <CollapsibleContent className="px-4 pb-3">
                      <FieldGroup>
                        <FormField
                          control={form.control}
                          name="team_id"
                          label={t("oldTeams.form.teamId", { defaultValue: "Team ID" })}
                          description={i18n.t("teams.id-of-the-team-you-want-to-create-if-not-pro", {
                            defaultValue:
                              "ID of the team you want to create. If not provided, it will be generated automatically.",
                          })}
                        >
                          {({ ref, value, ...field }) => (
                            <UIInput
                              {...field}
                              ref={ref}
                              value={value ?? ""}
                              placeholder={t("teams.teamIdPlaceholder", {
                                defaultValue: "Auto-generated if left empty",
                              })}
                            />
                          )}
                        </FormField>
                        <FormField
                          control={form.control}
                          name="team_member_budget"
                          label={labelWithHint(
                            t("oldTeams.form.teamMemberBudget", { defaultValue: "Team Member Budget (CNY)" }),
                            t("oldTeams.form.teamMemberBudgetTooltip", {
                              defaultValue: "This is the individual budget for a user in the team.",
                            }),
                          )}
                        >
                          {({ ref, value, ...field }) => (
                            <NumericalInput
                              {...field}
                              ref={ref}
                              value={value ?? ""}
                              maxLength={MAX_LIMIT_DIGITS}
                              maxDecimals={MAX_AMOUNT_DECIMALS}
                              onChange={(event: React.ChangeEvent<HTMLInputElement>) => {
                                field.onChange(event.target.value ? Number(event.target.value) : undefined);
                                revalidateField("team_member_budget");
                              }}
                              step={0.01}
                              precision={2}
                              width={200}
                            />
                          )}
                        </FormField>
                        <FormField
                          control={form.control}
                          name="team_member_key_duration"
                          label={labelWithHint(
                            t("oldTeams.form.teamMemberKeyDuration", {
                              defaultValue: "Team Member Key Duration (eg: 1d, 1mo)",
                            }),
                            t("oldTeams.form.teamMemberKeyDurationTooltip", {
                              defaultValue:
                                "Set a limit to the duration of a team member's key. Format: 30s (seconds), 30m (minutes), 30h (hours), 30d (days), 1mo (month)",
                            }),
                          )}
                        >
                          {({ ref, value, ...field }) => (
                            <UIInput
                              {...field}
                              ref={ref}
                              value={value ?? ""}
                              placeholder={t("oldTeams.form.teamMemberKeyDurationPlaceholder", {
                                defaultValue: "e.g., 30d",
                              })}
                            />
                          )}
                        </FormField>
                        <FormField
                          control={form.control}
                          name="team_member_rpm_limit"
                          label={labelWithHint(
                            t("oldTeams.form.teamMemberRpmLimit", { defaultValue: "Team Member RPM Limit" }),
                            t("oldTeams.form.teamMemberRpmLimitTooltip", {
                              defaultValue: "The RPM (Requests Per Minute) limit for individual team members",
                            }),
                          )}
                        >
                          {({ ref, value, onChange, ...field }) => (
                            <NumericalInput
                              {...field}
                              ref={ref}
                              value={value ?? ""}
                              step={1}
                              width={400}
                              maxLength={MAX_LIMIT_DIGITS}
                              onChange={(event: React.ChangeEvent<HTMLInputElement>) => {
                                onChange(event);
                                revalidateField("team_member_rpm_limit");
                              }}
                            />
                          )}
                        </FormField>
                        <FormField
                          control={form.control}
                          name="team_member_tpm_limit"
                          label={labelWithHint(
                            t("oldTeams.form.teamMemberTpmLimit", { defaultValue: "Team Member TPM Limit" }),
                            t("oldTeams.form.teamMemberTpmLimitTooltip", {
                              defaultValue: "The TPM (Tokens Per Minute) limit for individual team members",
                            }),
                          )}
                        >
                          {({ ref, value, onChange, ...field }) => (
                            <NumericalInput
                              {...field}
                              ref={ref}
                              value={value ?? ""}
                              step={1}
                              width={400}
                              maxLength={MAX_LIMIT_DIGITS}
                              onChange={(event: React.ChangeEvent<HTMLInputElement>) => {
                                onChange(event);
                                revalidateField("team_member_tpm_limit");
                              }}
                            />
                          )}
                        </FormField>
                        <FormField
                          control={form.control}
                          name="secret_manager_settings"
                          label={t("oldTeams.form.secretManagerSettings", { defaultValue: "Secret Manager Settings" })}
                          description={
                            premiumUser
                              ? "Enter secret manager configuration as a JSON object."
                              : "Premium feature - Upgrade to manage secret manager settings."
                          }
                        >
                          {({ ref, value, ...field }) => (
                            <Textarea
                              {...field}
                              ref={ref}
                              value={value ?? ""}
                              rows={4}
                              placeholder={t("oldTeams.form.secretManagerSettingsPlaceholder", {
                                defaultValue: '{"namespace": "admin", "mount": "secret", "path_prefix": "litellm"}',
                              })}
                              disabled={!premiumUser}
                            />
                          )}
                        </FormField>
                        <FormField
                          control={form.control}
                          name="guardrails"
                          className="mt-8"
                          label={labelWithDocsHint(
                            t("oldTeams.form.guardrails", { defaultValue: "Guardrails" }),
                            t("oldTeams.form.guardrailsTooltip", { defaultValue: "Setup your first guardrail" }),
                          )}
                          description={t("oldTeams.form.guardrailsHelp", {
                            defaultValue: "Select existing guardrails or enter new ones",
                          })}
                        >
                          {({ id, value, onChange }) => (
                            <TagsInput
                              id={id}
                              value={value ?? []}
                              onValueChange={onChange}
                              options={guardrailsList.map((name) => ({ value: name, label: name }))}
                              placeholder={t("oldTeams.form.guardrailsPlaceholder", {
                                defaultValue: "Select or enter guardrails",
                              })}
                            />
                          )}
                        </FormField>
                        {isProxyAdminRole(userRole || "") && (
                          <FormField
                            control={form.control}
                            name="disable_global_guardrails"
                            className="mt-4"
                            label={labelWithHint(
                              t("oldTeams.form.disableGlobalGuardrails", { defaultValue: "Disable Global Guardrails" }),
                              t("oldTeams.form.disableGlobalGuardrailsTooltip", {
                                defaultValue:
                                  "When enabled, this team will bypass any guardrails configured to run on every request (global guardrails)",
                              }),
                            )}
                            description={
                              premiumUser
                                ? t("oldTeams.form.disableGlobalGuardrailsHelp", {
                                    defaultValue: "Bypass global guardrails for this team",
                                  })
                                : t("oldTeams.form.disableGlobalGuardrailsPremium", {
                                    defaultValue: "Premium feature - Upgrade to disable global guardrails by team",
                                  })
                            }
                          >
                            {({ id, value, onChange }) => (
                              <Switch
                                id={id}
                                disabled={!premiumUser}
                                checked={value === true}
                                onCheckedChange={onChange}
                              />
                            )}
                          </FormField>
                        )}
                        {canViewPolicies && (
                          <FormField
                            control={form.control}
                            name="policies"
                            className="mt-8"
                            label={labelWithDocsHint(
                              t("oldTeams.form.policies", { defaultValue: "Policies" }),
                              t("oldTeams.form.policiesTooltip", {
                                defaultValue: "Apply policies to this team to control guardrails and other settings",
                              }),
                            )}
                            description={t("oldTeams.form.policiesHelp", {
                              defaultValue: "Select existing policies or enter new ones",
                            })}
                          >
                            {({ id, value, onChange }) => (
                              <TagsInput
                                id={id}
                                value={value ?? []}
                                onValueChange={onChange}
                                options={policiesList.map((name) => ({ value: name, label: name }))}
                                placeholder={t("oldTeams.form.policiesPlaceholder", {
                                  defaultValue: "Select or enter policies",
                                })}
                              />
                            )}
                          </FormField>
                        )}
                        <FormField
                          control={form.control}
                          name="access_group_ids"
                          className="mt-8"
                          label={labelWithHint(
                            t("oldTeams.form.accessGroups", { defaultValue: "Access Groups" }),
                            t("oldTeams.form.accessGroupsTooltip", {
                              defaultValue:
                                "Assign access groups to this team. Access groups control which models, MCP servers, and agents this team can use",
                            }),
                          )}
                          description={t("oldTeams.form.accessGroupsHelp", {
                            defaultValue: "Select access groups to assign to this team",
                          })}
                        >
                          {({ value, onChange }) => (
                            <AccessGroupSelector
                              value={value}
                              onChange={onChange}
                              placeholder={t("oldTeams.form.accessGroupsPlaceholder", {
                                defaultValue: "Select access groups (optional)",
                              })}
                            />
                          )}
                        </FormField>
                        <FormField
                          control={form.control}
                          name="allowed_vector_store_ids"
                          className="mt-8"
                          label={labelWithHint(
                            t("oldTeams.form.allowedVectorStores", { defaultValue: "Allowed Vector Stores" }),
                            t("oldTeams.form.allowedVectorStoresHelp", {
                              defaultValue:
                                "Select which vector stores this team can access by default. Leave empty for access to all vector stores",
                            }),
                          )}
                          description={t("oldTeams.form.allowedVectorStoresHelp", {
                            defaultValue:
                              "Select vector stores this team can access. Leave empty for access to all vector stores",
                          })}
                        >
                          {({ value, onChange }) => (
                            <VectorStoreSelector
                              onChange={onChange}
                              value={value}
                              accessToken={accessToken || ""}
                              placeholder={t("oldTeams.form.allowedVectorStoresPlaceholder", {
                                defaultValue: "Select vector stores (optional)",
                              })}
                            />
                          )}
                        </FormField>
                        <FormField
                          control={form.control}
                          name="allowed_passthrough_routes"
                          className="mt-8"
                          label={
                            !premiumUser
                              ? labelWithHint(
                                  t("oldTeams.form.allowedPassThroughRoutes", {
                                    defaultValue: "Allowed Pass Through Routes",
                                  }),
                                  t("oldTeams.form.allowedPassThroughRoutesPremiumTooltip", {
                                    defaultValue: "Premium feature - Upgrade to set allowed pass through routes",
                                  }),
                                )
                              : !isProxyAdminRole(userRole || "")
                                ? labelWithHint(
                                    t("oldTeams.form.allowedPassThroughRoutes", {
                                      defaultValue: "Allowed Pass Through Routes",
                                    }),
                                    t("oldTeams.form.allowedPassThroughRoutesAdminTooltip", {
                                      defaultValue: "Only proxy admins can set allowed pass through routes",
                                    }),
                                  )
                                : t("oldTeams.form.allowedPassThroughRoutes", {
                                    defaultValue: "Allowed Pass Through Routes",
                                  })
                          }
                        >
                          {({ value, onChange }) => (
                            <PassThroughRoutesSelector
                              value={value}
                              onChange={onChange}
                              accessToken={accessToken || ""}
                              placeholder={t("oldTeams.form.allowedPassThroughRoutesPlaceholder", {
                                defaultValue: "Select pass through routes (optional)",
                              })}
                              disabled={!premiumUser || !isProxyAdminRole(userRole || "")}
                            />
                          )}
                        </FormField>
                      </FieldGroup>
                    </CollapsibleContent>
                  </Collapsible>

                  <Collapsible
                    open={mcpSettingsOpen}
                    onOpenChange={setMcpSettingsOpen}
                    className="mt-8 mb-8 overflow-hidden rounded-lg border"
                  >
                    <CollapsibleTrigger className="group/section flex w-full items-center justify-between px-4 py-3 text-left">
                      <b>{t("oldTeams.accordions.mcpSettings", { defaultValue: "MCP Settings" })}</b>
                      <ChevronDown className="size-5 shrink-0 text-muted-foreground transition-transform group-data-[panel-open]/section:rotate-180" />
                    </CollapsibleTrigger>
                    <CollapsibleContent className="px-4 pb-3">
                      <FormField
                        control={form.control}
                        name="allowed_mcp_servers_and_groups"
                        className="mt-4"
                        label={labelWithHint(
                          t("oldTeams.form.allowedMcpServers", { defaultValue: "Allowed MCP Servers" }),
                          t("oldTeams.form.allowedMcpServersHelp", {
                            defaultValue: "Select which MCP servers or access groups this team can access",
                          }),
                        )}
                        description={t("oldTeams.form.allowedMcpServersHelp", {
                          defaultValue: "Select MCP servers or access groups this team can access",
                        })}
                      >
                        {({ value, onChange }) => (
                          <MCPServerSelector
                            onChange={onChange}
                            value={value}
                            accessToken={accessToken || ""}
                            placeholder={t("oldTeams.form.allowedMcpServersPlaceholder", {
                              defaultValue: "Select MCP servers or access groups (optional)",
                            })}
                            allowAllProxyMcpServers={isProxyAdminRole(userRole || "")}
                          />
                        )}
                      </FormField>

                      <div className="mt-6">
                        <MCPToolPermissions
                          accessToken={accessToken || ""}
                          selectedServers={watchedMcpSelection?.servers || []}
                          selectedAccessGroups={watchedMcpSelection?.accessGroups || []}
                          selectedToolsets={watchedMcpSelection?.toolsets || []}
                          toolPermissions={watchedToolPermissions || {}}
                          onChange={(toolPerms) => form.setValue("mcp_tool_permissions", toolPerms)}
                        />
                      </div>
                    </CollapsibleContent>
                  </Collapsible>

                  <Collapsible
                    open={agentSettingsOpen}
                    onOpenChange={setAgentSettingsOpen}
                    className="mt-8 mb-8 overflow-hidden rounded-lg border"
                  >
                    <CollapsibleTrigger className="group/section flex w-full items-center justify-between px-4 py-3 text-left">
                      <b>{t("oldTeams.accordions.agentSettings", { defaultValue: "Agent Settings" })}</b>
                      <ChevronDown className="size-5 shrink-0 text-muted-foreground transition-transform group-data-[panel-open]/section:rotate-180" />
                    </CollapsibleTrigger>
                    <CollapsibleContent className="px-4 pb-3">
                      <FormField
                        control={form.control}
                        name="allowed_agents_and_groups"
                        className="mt-4"
                        label={labelWithHint(
                          t("oldTeams.form.allowedAgents", { defaultValue: "Allowed Agents" }),
                          t("oldTeams.form.allowedAgentsHelp", {
                            defaultValue: "Select which agents or access groups this team can access",
                          }),
                        )}
                        description={t("oldTeams.form.allowedAgentsHelp", {
                          defaultValue: "Select agents or access groups this team can access",
                        })}
                      >
                        {({ value, onChange }) => (
                          <AgentSelector
                            onChange={onChange}
                            value={value}
                            accessToken={accessToken || ""}
                            placeholder={t("oldTeams.form.allowedAgentsPlaceholder", {
                              defaultValue: "Select agents or access groups (optional)",
                            })}
                          />
                        )}
                      </FormField>
                    </CollapsibleContent>
                  </Collapsible>

                  <Collapsible
                    open={searchToolSettingsOpen}
                    onOpenChange={setSearchToolSettingsOpen}
                    className="mt-8 mb-8 overflow-hidden rounded-lg border"
                  >
                    <CollapsibleTrigger className="group/section flex w-full items-center justify-between px-4 py-3 text-left">
                      <b>{t("oldTeams.accordions.searchToolSettings", { defaultValue: "Search Tool Settings" })}</b>
                      <ChevronDown className="size-5 shrink-0 text-muted-foreground transition-transform group-data-[panel-open]/section:rotate-180" />
                    </CollapsibleTrigger>
                    <CollapsibleContent className="px-4 pb-3">
                      <FormField
                        control={form.control}
                        name="object_permission_search_tools"
                        className="mt-4"
                        label={labelWithHint(
                          t("oldTeams.form.allowedSearchTools", { defaultValue: "Allowed Search Tools" }),
                          t("oldTeams.form.allowedSearchToolsTooltip", {
                            defaultValue:
                              "Select which search tools this team can access. Leave empty to allow all search tools.",
                          }),
                        )}
                        description={t("oldTeams.form.allowedSearchToolsHelp", {
                          defaultValue: "Restrict which configured search tools keys on this team may call.",
                        })}
                      >
                        {({ value, onChange }) => (
                          <SearchToolSelector
                            onChange={onChange}
                            value={value}
                            accessToken={accessToken || ""}
                            placeholder={t("oldTeams.form.allowedSearchToolsPlaceholder", {
                              defaultValue: "Select search tools (optional, empty = all allowed)",
                            })}
                          />
                        )}
                      </FormField>
                    </CollapsibleContent>
                  </Collapsible>

                  <Collapsible
                    open={skillSettingsOpen}
                    onOpenChange={setSkillSettingsOpen}
                    className="mt-8 mb-8 overflow-hidden rounded-lg border"
                  >
                    <CollapsibleTrigger className="group/section flex w-full items-center justify-between px-4 py-3 text-left">
                      <b>{t("organisms.createKeyButton.skillSettingsHeader", { defaultValue: "Skill Settings" })}</b>
                      <ChevronDown className="size-5 shrink-0 text-muted-foreground transition-transform group-data-[panel-open]/section:rotate-180" />
                    </CollapsibleTrigger>
                    <CollapsibleContent className="px-4 pb-3">
                      <FormField
                        control={form.control}
                        name="object_permission_skills"
                        className="mt-4"
                        label={labelWithHint(
                          t("oldTeams.form.allowedSkills", { defaultValue: "Allowed Skills" }),
                          t("oldTeams.form.allowedSkillsTooltip", {
                            defaultValue:
                              "Enabled skills are visible to every team. Grant disabled (private) Claude Code plugins to this team here.",
                          }),
                        )}
                        description={t("oldTeams.form.allowedSkillsHelp", {
                          defaultValue: "Private skills keys on this team may see in the Claude Code marketplace.",
                        })}
                      >
                        {({ value, onChange }) => (
                          <SkillSelector
                            onChange={onChange}
                            value={value}
                            accessToken={accessToken || ""}
                            placeholder={t("oldTeams.form.allowedSkillsPlaceholder", {
                              defaultValue: "Select skills (optional)",
                            })}
                          />
                        )}
                      </FormField>
                    </CollapsibleContent>
                  </Collapsible>

                  <Collapsible className="mt-8 mb-8 overflow-hidden rounded-lg border">
                    <CollapsibleTrigger className="group/section flex w-full items-center justify-between px-4 py-3 text-left">
                      <b>{t("oldTeams.accordions.loggingSettings", { defaultValue: "Logging Settings" })}</b>
                      <ChevronDown className="size-5 shrink-0 text-muted-foreground transition-transform group-data-[panel-open]/section:rotate-180" />
                    </CollapsibleTrigger>
                    <CollapsibleContent className="px-4 pb-3">
                      <div className="mt-4">
                        <PremiumLoggingSettings
                          value={loggingSettings}
                          onChange={setLoggingSettings}
                          premiumUser={premiumUser}
                        />
                      </div>
                    </CollapsibleContent>
                  </Collapsible>

                  <Collapsible
                    key={`router-settings-accordion-${routerSettingsKey}`}
                    className="mt-8 mb-8 overflow-hidden rounded-lg border"
                  >
                    <CollapsibleTrigger className="group/section flex w-full items-center justify-between px-4 py-3 text-left">
                      <b>{t("oldTeams.accordions.routerSettings", { defaultValue: "Router Settings" })}</b>
                      <ChevronDown className="size-5 shrink-0 text-muted-foreground transition-transform group-data-[panel-open]/section:rotate-180" />
                    </CollapsibleTrigger>
                    <CollapsibleContent className="px-4 pb-3">
                      <div className="mt-4 w-full">
                        <RouterSettingsAccordion
                          key={routerSettingsKey}
                          accessToken={accessToken || ""}
                          value={routerSettings || undefined}
                          onChange={setRouterSettings}
                          modelData={
                            userModels.length > 0
                              ? { data: userModels.map((model) => ({ model_name: model })) }
                              : undefined
                          }
                        />
                      </div>
                    </CollapsibleContent>
                  </Collapsible>

                  <Collapsible className="mt-8 mb-8 overflow-hidden rounded-lg border">
                    <CollapsibleTrigger className="group/section flex w-full items-center justify-between px-4 py-3 text-left">
                      <b>{t("oldTeams.accordions.modelAliases", { defaultValue: "Model Aliases" })}</b>
                      <ChevronDown className="size-5 shrink-0 text-muted-foreground transition-transform group-data-[panel-open]/section:rotate-180" />
                    </CollapsibleTrigger>
                    <CollapsibleContent className="px-4 pb-3">
                      <div className="mt-4">
                        <p className="mb-4 block text-sm text-muted-foreground">
                          {i18n.t("teams.create-custom-aliases-for-models-that-can-be", {
                            defaultValue:
                              "Create custom aliases for models that can be used by team members in API calls. This allows you to create shortcuts for specific models.",
                          })}
                        </p>
                        <ModelAliasManager
                          accessToken={accessToken || ""}
                          initialModelAliases={modelAliases}
                          onAliasUpdate={setModelAliases}
                          showExampleConfig={false}
                        />
                      </div>
                    </CollapsibleContent>
                  </Collapsible>
                </FieldGroup>
                <div className="mt-[10px] text-right">
                  <UIButton type="submit" data-testid="create-team-submit">
                    {t("oldTeams.createTeam", { defaultValue: "Create Team" })}
                  </UIButton>
                </div>
              </form>
            </TooltipProvider>
          </DialogContent>
        </Dialog>
      )}
    </Page>
  );
};

export default Teams;
