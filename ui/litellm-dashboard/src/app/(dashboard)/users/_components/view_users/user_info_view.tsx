import i18n from "@/lib/i18n";
import { roleLabel } from "@/utils/roleLabels";

import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  userGetInfoV2,
  UserInfoV2Response,
  userDeleteCall,
  userUpdateUserCall,
  modelAvailableCall,
  invitationCreateCall,
  getProxyBaseUrl,
  teamListCall,
  teamMemberAddCall,
  teamMemberDeleteCall,
  Member,
} from "@/components/networking";
import { SimpleTooltip } from "@/components/ui/tooltip";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { hasProxyWideSpendView, rolesWithWriteAccess } from "@/utils/roles";
import { teamDetailHref } from "@/utils/entityLinks";
import { BadgeLink } from "@/components/shared/BadgeLink";
import CopyButton from "@/components/shared/CopyButton";
import { UserEditView } from "../user_edit_view";
import {
  AmountText,
  budgetSummary,
  fetchTeamDetails,
  MEMBER_ROLE_OPTIONS,
  personalModelLabel,
  type TeamDisplayInfo,
} from "./UserInfoDisplay";
import OnboardingModal, { InvitationLink } from "@/components/onboarding_link";
import { ArrowLeft, Plus, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "@/lib/toast";
import { getBudgetDurationLabel } from "@/components/common_components/budget_duration_dropdown";
import DeleteResourceModal from "@/components/common_components/DeleteResourceModal";
import useAuthorized from "@/app/(dashboard)/hooks/useAuthorized";
import MCPServerPermissions from "@/components/permissions/MCPServerPermissions";
import { useMCPServers } from "@/app/(dashboard)/hooks/mcpServers/useMCPServers";
import { useMCPToolsets } from "@/app/(dashboard)/hooks/mcpServers/useMCPToolsets";
import { extractMcpEntitlement } from "@/components/mcp_server_management/mcpEntitlement";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import ScopedSavingsTab from "@/components/shared/ScopedSavingsTab";
import { AutoRouterUsageView } from "@/app/(dashboard)/cost-optimization/_components/AutoRouterBenchmarksTab";
import { useActivityDateRange } from "@/app/(dashboard)/cost-optimization/_components/useDailyActivityRange";

const ADD_TEAM_FIELD_ID = "add-team-team";
const ADD_TEAM_ROLE_FIELD_ID = "add-team-role";

interface TeamOption {
  team_id: string;
  team_alias: string;
}

interface UserInfoViewProps {
  userId: string;
  onClose: () => void;
  accessToken: string | null;
  userRole: string | null;
  onDelete?: () => void;
  possibleUIRoles: Record<string, Record<string, string>> | null;
  initialTab?: number; // 0 for Overview, 1 for Details
  startInEditMode?: boolean;
  onUserUpdated?: () => void;
}

export default function UserInfoView({
  userId,
  onClose,
  accessToken,
  userRole,
  onDelete,
  possibleUIRoles,
  initialTab = 0,
  startInEditMode = false,
  onUserUpdated,
}: UserInfoViewProps) {
  const { premiumUser, userId: signedInUserId } = useAuthorized();
  const canViewAutoRouterUsage = hasProxyWideSpendView(userRole);
  const canViewSavings = canViewAutoRouterUsage || (Boolean(userId.trim()) && userId === signedInUserId);
  const activityDateRange = useActivityDateRange();
  const [userData, setUserData] = useState<UserInfoV2Response | null>(null);
  const [teamDetails, setTeamDetails] = useState<TeamDisplayInfo[]>([]);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isDeletingUser, setIsDeletingUser] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(startInEditMode);
  const [userModels, setUserModels] = useState<string[]>([]);
  const [isInvitationLinkModalVisible, setIsInvitationLinkModalVisible] = useState(false);
  const [invitationLinkData, setInvitationLinkData] = useState<InvitationLink | null>(null);
  const [baseUrl, setBaseUrl] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<string>(initialTab === 1 ? "details" : "overview");
  const hiddenSavingsTab = activeTab === "savings" && !canViewSavings;
  const hiddenRouterTab = activeTab === "auto-router-usage" && !canViewAutoRouterUsage;
  const [isTeamsExpanded, setIsTeamsExpanded] = useState(false);
  const [isAddTeamModalOpen, setIsAddTeamModalOpen] = useState(false);
  const [isRemoveTeamModalOpen, setIsRemoveTeamModalOpen] = useState(false);
  const [teamToRemove, setTeamToRemove] = useState<TeamDisplayInfo | null>(null);
  const [isAddingTeam, setIsAddingTeam] = useState(false);
  const [isRemovingTeam, setIsRemovingTeam] = useState(false);
  const [allTeams, setAllTeams] = useState<Array<{ team_id: string; team_alias: string }>>([]);
  const [selectedTeamId, setSelectedTeamId] = useState<string>("");
  const [selectedRole, setSelectedRole] = useState<string>("user");
  const [isLoadingTeams, setIsLoadingTeams] = useState(false);
  const { data: allMcpServers = [] } = useMCPServers();
  const { data: allMcpToolsets = [] } = useMCPToolsets();

  React.useEffect(() => {
    setBaseUrl(getProxyBaseUrl());
  }, []);

  React.useEffect(() => {
    const fetchData = async () => {
      try {
        if (!accessToken) return;
        const data = await userGetInfoV2(accessToken, userId);
        setUserData(data);

        // Fetch team details for display (team aliases)
        setTeamDetails(await fetchTeamDetails(accessToken, data.teams ?? []));

        // Fetch available models
        const modelDataResponse = await modelAvailableCall(accessToken, userId, userRole || "");
        const availableModels = modelDataResponse.data.map((model: any) => model.id);
        setUserModels(availableModels);
      } catch (error) {
        console.error("Error fetching user data:", error);
        toast.fromError(
          i18n.t("viewUsers.notifications.failedFetchUserData", { defaultValue: "Failed to fetch user data" }),
        );
      } finally {
        setIsLoading(false);
      }
    };

    fetchData();
  }, [accessToken, userId, userRole]);

  const isProxyAdmin = userRole === "proxy_admin" || userRole === "Admin";

  const fetchAllTeams = async () => {
    if (!accessToken) return;
    setIsLoadingTeams(true);
    try {
      const teams = await teamListCall(accessToken, null);
      setAllTeams(
        (teams || []).map((t: any) => ({
          team_id: t.team_id,
          team_alias: t.team_alias || t.team_id,
        })),
      );
    } catch (error) {
      console.error("Error fetching teams:", error);
    } finally {
      setIsLoadingTeams(false);
    }
  };

  const handleOpenAddTeamModal = () => {
    setSelectedTeamId("");
    setSelectedRole("user");
    setIsAddTeamModalOpen(true);
    fetchAllTeams();
  };

  const handleAddTeamSubmit = async () => {
    if (!accessToken || !selectedTeamId) return;
    setIsAddingTeam(true);
    try {
      const member: Member = {
        role: selectedRole,
        user_id: userId,
      };
      await teamMemberAddCall(accessToken, selectedTeamId, member);
      toast.success(
        i18n.t("viewUsers.notifications.userAddedToTeam", { defaultValue: "User added to team successfully" }),
      );
      setIsAddTeamModalOpen(false);
      const data = await userGetInfoV2(accessToken, userId);
      setUserData(data);
      setTeamDetails(await fetchTeamDetails(accessToken, data.teams ?? []));
      onUserUpdated?.();
    } catch (error: any) {
      console.error("Error adding user to team:", error);
      toast.fromError(
        error?.message ||
          i18n.t("viewUsers.notifications.failedAddToTeam", { defaultValue: "Failed to add user to team" }),
      );
    } finally {
      setIsAddingTeam(false);
    }
  };

  const handleOpenRemoveTeamModal = (team: TeamDisplayInfo) => {
    setTeamToRemove(team);
    setIsRemoveTeamModalOpen(true);
  };

  const handleRemoveTeamConfirm = async () => {
    if (!accessToken || !teamToRemove) return;
    setIsRemovingTeam(true);
    try {
      const member: Member = {
        role: "user",
        user_id: userId,
      };
      await teamMemberDeleteCall(accessToken, teamToRemove.team_id, member);
      toast.success(
        i18n.t("viewUsers.notifications.userRemovedFromTeam", { defaultValue: "User removed from team successfully" }),
      );
      setIsRemoveTeamModalOpen(false);
      setTeamToRemove(null);
      const data = await userGetInfoV2(accessToken, userId);
      setUserData(data);
      setTeamDetails(await fetchTeamDetails(accessToken, data.teams ?? []));
      onUserUpdated?.();
    } catch (error: any) {
      console.error("Error removing user from team:", error);
      toast.fromError(
        error?.message ||
          i18n.t("viewUsers.notifications.failedRemoveFromTeam", { defaultValue: "Failed to remove user from team" }),
      );
    } finally {
      setIsRemovingTeam(false);
    }
  };

  const handleRemoveTeamCancel = () => {
    setIsRemoveTeamModalOpen(false);
    setTeamToRemove(null);
  };

  const availableTeamsForAdd = allTeams.filter((t) => !teamDetails.some((td) => td.team_id === t.team_id));

  const selectedTeamOption = availableTeamsForAdd.find((team) => team.team_id === selectedTeamId) ?? null;

  const handleResetPassword = async () => {
    if (!accessToken) {
      toast.fromError(
        i18n.t("bulkEditUsers.notifications.accessTokenNotFound", { defaultValue: "Access token not found" }),
      );
      return;
    }
    try {
      toast.success(
        i18n.t("viewUsers.notifications.generatingPasswordResetLink", {
          defaultValue: "Generating password reset link...",
        }),
      );
      const data = await invitationCreateCall(accessToken, userId);
      setInvitationLinkData(data);
      setIsInvitationLinkModalVisible(true);
    } catch (error) {
      toast.fromError(
        i18n.t("viewUsers.notifications.failedGeneratePasswordReset", {
          defaultValue: "Failed to generate password reset link",
        }),
      );
    }
  };

  const handleDelete = async () => {
    try {
      if (!accessToken) return;
      setIsDeletingUser(true);
      await userDeleteCall(accessToken, [userId]);
      toast.success(
        i18n.t("viewUsers.notifications.userDeletedSuccess", { defaultValue: "User deleted successfully" }),
      );
      if (onDelete) {
        onDelete();
      }
      onClose();
    } catch (error) {
      console.error("Error deleting user:", error);
      toast.fromError(i18n.t("viewUsers.notifications.failedDeleteUser", { defaultValue: "Failed to delete user" }));
    } finally {
      setIsDeleteModalOpen(false);
      setIsDeletingUser(false);
    }
  };

  const cancelDelete = () => {
    setIsDeleteModalOpen(false);
  };

  const handleUserUpdate = async (formValues: Record<string, any>) => {
    try {
      if (!accessToken || !userData) return;

      const mcpEntitlement = extractMcpEntitlement(formValues, allMcpServers, allMcpToolsets);
      const userFields = Object.fromEntries(
        Object.entries(formValues).filter(
          ([field]) => field !== "mcp_servers_and_groups" && field !== "mcp_tool_permissions",
        ),
      );

      await userUpdateUserCall(
        accessToken,
        mcpEntitlement ? { ...userFields, object_permission: mcpEntitlement } : userFields,
        null,
      );

      try {
        const refreshed = await userGetInfoV2(accessToken, userId);
        setUserData(refreshed);
        setTeamDetails(await fetchTeamDetails(accessToken, refreshed.teams ?? []));
      } catch (refreshError) {
        console.error("Error refreshing user data:", refreshError);
      }
      onUserUpdated?.();

      toast.success(i18n.t("viewUsers.notifications.userUpdatedSingle", { defaultValue: "User updated successfully" }));
      setIsEditing(false);
    } catch (error) {
      console.error("Error updating user:", error);
      toast.fromError(i18n.t("viewUsers.notifications.failedUpdateUser", { defaultValue: "Failed to update user" }));
    }
  };

  if (isLoading) {
    return (
      <div className="p-4">
        <Button variant="ghost" onClick={onClose} className="mb-4">
          <ArrowLeft />
          {i18n.t("viewUsers.userInfoView.backToUsers", { defaultValue: "Back to Users" })}
        </Button>
        <p className="text-sm">
          {i18n.t("viewUsers.userInfoView.loadingUserData", { defaultValue: "Loading user data..." })}
        </p>
      </div>
    );
  }

  if (!userData) {
    return (
      <div className="p-4">
        <Button variant="ghost" onClick={onClose} className="mb-4">
          <ArrowLeft />
          {i18n.t("viewUsers.userInfoView.backToUsers", { defaultValue: "Back to Users" })}
        </Button>
        <p className="text-sm">{i18n.t("viewUsers.userInfoView.userNotFound", { defaultValue: "User not found" })}</p>
      </div>
    );
  }

  // Build a legacy-compatible shape for UserEditView
  const userDataForEdit = {
    user_id: userData.user_id,
    user_info: {
      user_email: userData.user_email,
      user_alias: userData.user_alias,
      user_role: userData.user_role,
      models: userData.models,
      max_budget: userData.max_budget,
      tpm_limit: userData.tpm_limit,
      rpm_limit: userData.rpm_limit,
      budget_duration: userData.budget_duration,
      metadata: userData.metadata,
      // Without these the per-model budget editor mounts empty and a save
      // replaces the user's existing budgets with whatever was typed.
      model_max_budget: userData.model_max_budget,
      model_max_budget_usage: userData.model_max_budget_usage,
    },
  };

  return (
    <div className="p-4">
      <div className="flex justify-between items-center mb-6">
        <div>
          <Button variant="ghost" onClick={onClose} className="mb-4">
            <ArrowLeft />
            {i18n.t("viewUsers.userInfoView.backToUsers", { defaultValue: "Back to Users" })}
          </Button>
          <div className="flex items-center gap-1">
            <h2 className="text-xl font-semibold">
              {userData.user_email || i18n.t("viewUsers.userInfoView.userFallbackTitle", { defaultValue: "User" })}
            </h2>
            {userData.user_email && (
              <CopyButton
                value={userData.user_email}
                label={i18n.t("user.copyEmail", { defaultValue: "Copy email" })}
                variant="action"
                iconOnly
              />
            )}
          </div>
          <div className="flex items-center cursor-pointer">
            <span className="text-sm text-muted-foreground font-mono">{userData.user_id}</span>
            <CopyButton
              value={userData.user_id}
              label={i18n.t("user.copyUserId", { defaultValue: "Copy user ID" })}
              variant="action"
              iconOnly
            />
          </div>
        </div>
        {userRole && rolesWithWriteAccess.includes(userRole) && (
          <div className="flex items-center space-x-2">
            <Button variant="secondary" onClick={handleResetPassword} className="flex items-center">
              <RefreshCw />
              {i18n.t("viewUsers.userInfoView.resetPassword", { defaultValue: "Reset Password" })}
            </Button>
            <Button
              variant="secondary"
              onClick={() => setIsDeleteModalOpen(true)}
              className="flex items-center text-destructive border-destructive hover:bg-destructive/10"
            >
              <Trash2 />
              {i18n.t("viewUsers.userInfoView.deleteUser", { defaultValue: "Delete User" })}
            </Button>
          </div>
        )}
      </div>

      <DeleteResourceModal
        isOpen={isDeleteModalOpen}
        title={i18n.t("viewUsers.deleteModal.title", { defaultValue: "Delete User?" })}
        message={i18n.t("viewUsers.deleteModal.message", {
          defaultValue: "Are you sure you want to delete this user? This action cannot be undone.",
        })}
        resourceInformationTitle={i18n.t("viewUsers.deleteModal.resourceInfoTitle", {
          defaultValue: "User Information",
        })}
        resourceInformation={[
          { label: i18n.t("viewUsers.userInfoView.emailLabel", { defaultValue: "Email" }), value: userData.user_email },
          {
            label: i18n.t("viewUsers.userInfoView.userIdLabel", { defaultValue: "User ID" }),
            value: userData.user_id,
            code: true,
          },
          {
            label: i18n.t("viewUsers.deleteModal.labelGlobalProxyRole", { defaultValue: "Global Proxy Role" }),
            value: userData.user_role
              ? roleLabel(userData.user_role, possibleUIRoles?.[userData.user_role]?.ui_label)
              : "-",
          },
          {
            label: i18n.t("viewUsers.deleteModal.labelTotalSpend", { defaultValue: "Total Spend (CNY)" }),
            value: userData.spend !== null && userData.spend !== undefined ? userData.spend.toFixed(2) : undefined,
          },
        ]}
        onCancel={cancelDelete}
        onOk={handleDelete}
        confirmLoading={isDeletingUser}
      />

      <Tabs
        value={hiddenSavingsTab || hiddenRouterTab ? "overview" : activeTab}
        onValueChange={(v: unknown) => setActiveTab(String(v))}
        className="gap-0"
      >
        <TabsList variant="line" className="mb-4">
          <TabsTrigger value="overview" className="flex-none data-active:text-primary after:bg-primary">
            {i18n.t("viewUsers.userInfoView.overviewTab", { defaultValue: "Overview" })}
          </TabsTrigger>
          <TabsTrigger value="details" className="flex-none data-active:text-primary after:bg-primary">
            {i18n.t("viewUsers.userInfoView.detailsTab", { defaultValue: "Details" })}
          </TabsTrigger>
          {canViewSavings && (
            <TabsTrigger value="savings" className="flex-none data-active:text-primary after:bg-primary">
              {i18n.t("viewUsers.userInfoView.savingsTab", { defaultValue: "Savings" })}
            </TabsTrigger>
          )}
          {canViewAutoRouterUsage && (
            <TabsTrigger value="auto-router-usage" className="flex-none data-active:text-primary after:bg-primary">
              {i18n.t("userInfoView.auto-router-usage", { defaultValue: "Auto-router usage" })}
            </TabsTrigger>
          )}
        </TabsList>

        {/* Overview Panel */}
        <TabsContent value="overview" keepMounted>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            <Card className="block p-6">
              <p>{i18n.t("viewUsers.userInfoView.spend", { defaultValue: "Spend" })}</p>
              <div className="mt-2">
                <AmountText value={userData.spend ?? 0} className="text-lg font-medium" />
                <p className="truncate" title={budgetSummary(userData.max_budget)}>
                  {budgetSummary(userData.max_budget)}
                </p>
              </div>
            </Card>

            <Card className="block p-6">
              <div className="flex justify-between items-center mb-2">
                <p>{i18n.t("viewUsers.userInfoView.teams", { defaultValue: "Teams" })}</p>
                {isProxyAdmin && (
                  <Button variant="ghost" size="sm" onClick={handleOpenAddTeamModal}>
                    <Plus />
                    {i18n.t("viewUsers.userInfoView.addTeam", { defaultValue: "Add Team" })}
                  </Button>
                )}
              </div>
              <div className="mt-2">
                {teamDetails.length > 0 ? (
                  <div className="max-h-60 overflow-y-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>
                            {i18n.t("viewUsers.userInfoView.teamName", { defaultValue: "Team Name" })}
                          </TableHead>
                          {isProxyAdmin && (
                            <TableHead className="text-right">
                              {i18n.t("common.actions", { defaultValue: "Actions" })}
                            </TableHead>
                          )}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {teamDetails.slice(0, isTeamsExpanded ? teamDetails.length : 20).map((team) => (
                          <TableRow key={team.team_id}>
                            <TableCell>
                              <div className="flex flex-col">
                                <BadgeLink href={teamDetailHref(team.team_id)}>
                                  {team.team_alias || team.team_id}
                                </BadgeLink>
                                {team.team_alias && (
                                  <span className="font-mono text-xs text-muted-foreground break-all">
                                    {team.team_id}
                                  </span>
                                )}
                              </div>
                            </TableCell>
                            {isProxyAdmin && (
                              <TableCell className="text-right">
                                <Button
                                  variant="ghost"
                                  size="icon-sm"
                                  aria-label={i18n.t("viewUsers.userInfoView.removeFromTeamAria", {
                                    team: team.team_alias || team.team_id,
                                    defaultValue: "Remove from {{team}}",
                                  })}
                                  onClick={() => handleOpenRemoveTeamModal(team)}
                                  className="text-destructive"
                                >
                                  <Trash2 />
                                </Button>
                              </TableCell>
                            )}
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                ) : (
                  <p>{i18n.t("viewUsers.userInfoView.noTeams", { defaultValue: "No teams" })}</p>
                )}
                {!isTeamsExpanded && teamDetails.length > 20 && (
                  <Button variant="ghost" size="sm" className="mt-2" onClick={() => setIsTeamsExpanded(true)}>
                    {i18n.t("viewUsers.userInfoView.moreTeams", {
                      count: teamDetails.length - 20,
                      defaultValue: "+{{count}} more",
                    })}
                  </Button>
                )}
                {isTeamsExpanded && teamDetails.length > 20 && (
                  <Button variant="ghost" size="sm" className="mt-2" onClick={() => setIsTeamsExpanded(false)}>
                    {i18n.t("viewUsers.userInfoView.showLess", { defaultValue: "Show Less" })}
                  </Button>
                )}
              </div>
            </Card>

            <Card className="block p-6">
              <p>{i18n.t("viewUsers.userInfoView.personalModels", { defaultValue: "Personal Models" })}</p>
              <div className="mt-2">
                {userData.models?.length && userData.models?.length > 0 ? (
                  userData.models?.map((model, index) => (
                    <p key={index} className="truncate" title={personalModelLabel(model)}>
                      {personalModelLabel(model)}
                    </p>
                  ))
                ) : (
                  <p>{i18n.t("viewUsers.userInfoView.allProxyModels", { defaultValue: "All proxy models" })}</p>
                )}
              </div>
            </Card>
          </div>
        </TabsContent>

        {/* Details Panel */}
        <TabsContent value="details" keepMounted>
          <Card className="block p-6">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-medium">
                {i18n.t("viewUsers.userInfoView.userSettings", { defaultValue: "User Settings" })}
              </h3>
              {!isEditing && userRole && rolesWithWriteAccess.includes(userRole) && (
                <Button onClick={() => setIsEditing(true)}>
                  {i18n.t("viewUsers.userInfoView.editSettings", { defaultValue: "Edit Settings" })}
                </Button>
              )}
            </div>

            {isEditing && userData ? (
              <UserEditView
                userData={userDataForEdit}
                onCancel={() => setIsEditing(false)}
                onSubmit={handleUserUpdate}
                teams={teamDetails}
                accessToken={accessToken}
                userID={userId}
                userRole={userRole}
                userModels={userModels}
                possibleUIRoles={possibleUIRoles}
                objectPermission={userData.object_permission}
                premiumUser={premiumUser === true}
              />
            ) : (
              <div className="space-y-4">
                <div>
                  <p className="font-medium">
                    {i18n.t("viewUsers.userInfoView.userIdLabel", { defaultValue: "User ID" })}
                  </p>
                  <div className="flex items-center cursor-pointer">
                    <span className="font-mono">{userData.user_id}</span>
                    <CopyButton
                      value={userData.user_id}
                      label={i18n.t("user.copyUserId", { defaultValue: "Copy user ID" })}
                      variant="action"
                      iconOnly
                    />
                  </div>
                </div>

                <div>
                  <p className="font-medium">
                    {i18n.t("viewUsers.userInfoView.emailLabel", { defaultValue: "Email" })}
                  </p>
                  <div className="flex items-center">
                    <p>{userData.user_email || i18n.t("viewUsers.userInfoView.notSet", { defaultValue: "Not Set" })}</p>
                    {userData.user_email && (
                      <CopyButton
                        value={userData.user_email}
                        label={i18n.t("user.copyEmail", { defaultValue: "Copy email" })}
                        variant="action"
                        iconOnly
                      />
                    )}
                  </div>
                </div>

                <div>
                  <p className="font-medium">{i18n.t("userEditView.userAliasLabel", { defaultValue: "User Alias" })}</p>
                  <p>{userData.user_alias || i18n.t("viewUsers.userInfoView.notSet", { defaultValue: "Not Set" })}</p>
                </div>

                <div>
                  <p className="font-medium">
                    {i18n.t("viewUsers.deleteModal.labelGlobalProxyRole", { defaultValue: "Global Proxy Role" })}
                  </p>
                  <p>
                    {userData.user_role
                      ? roleLabel(userData.user_role, possibleUIRoles?.[userData.user_role]?.ui_label)
                      : i18n.t("viewUsers.userInfoView.notSet", { defaultValue: "Not Set" })}
                  </p>
                </div>

                <div>
                  <p className="font-medium">
                    {i18n.t("viewUsers.userInfoView.createdLabel", { defaultValue: "Created" })}
                  </p>
                  <p>
                    {userData.created_at
                      ? new Date(userData.created_at).toLocaleString()
                      : i18n.t("viewUsers.userInfoView.unknown", { defaultValue: "Unknown" })}
                  </p>
                </div>

                <div>
                  <p className="font-medium">
                    {i18n.t("viewUsers.userInfoView.lastUpdatedLabel", { defaultValue: "Last Updated" })}
                  </p>
                  <p>
                    {userData.updated_at
                      ? new Date(userData.updated_at).toLocaleString()
                      : i18n.t("viewUsers.userInfoView.unknown", { defaultValue: "Unknown" })}
                  </p>
                </div>

                <div>
                  <p className="font-medium">
                    {i18n.t("viewUsers.userInfoView.personalModels", { defaultValue: "Personal Models" })}
                  </p>
                  <div className="flex flex-wrap gap-2 mt-1">
                    {userData.models?.length && userData.models?.length > 0 ? (
                      userData.models?.map((model, index) => (
                        <span key={index} className="px-2 py-1 bg-info/15 rounded-sm text-xs">
                          {personalModelLabel(model)}
                        </span>
                      ))
                    ) : (
                      <p>{i18n.t("viewUsers.userInfoView.allProxyModels", { defaultValue: "All proxy models" })}</p>
                    )}
                  </div>
                </div>

                <div>
                  <p className="font-medium">
                    {i18n.t("viewUsers.userInfoView.maxBudgetLabel", { defaultValue: "Max Budget" })}
                  </p>
                  <p>
                    {userData.max_budget !== null && userData.max_budget !== undefined ? (
                      <AmountText value={userData.max_budget} decimals={4} />
                    ) : (
                      i18n.t("viewUsers.userInfoView.unlimitedBudget", { defaultValue: "Unlimited" })
                    )}
                  </p>
                </div>

                <div>
                  <p className="font-medium">
                    {i18n.t("viewUsers.userInfoView.budgetResetLabel", { defaultValue: "Budget Reset" })}
                  </p>
                  <p>{getBudgetDurationLabel(userData.budget_duration ?? null)}</p>
                </div>

                <div>
                  <p className="font-medium">
                    {i18n.t("viewUsers.userInfoView.metadataLabel", { defaultValue: "Metadata" })}
                  </p>
                  <pre className="bg-muted p-2 rounded-sm text-xs overflow-auto mt-1">
                    {JSON.stringify(userData.metadata || {}, null, 2)}
                  </pre>
                </div>

                <div>
                  <p className="font-medium mb-2">
                    {i18n.t("viewUsers.userInfoView.mcpPermissionsLabel", { defaultValue: "MCP Permissions" })}
                  </p>
                  <MCPServerPermissions
                    mcpServers={userData.object_permission?.mcp_servers || []}
                    mcpAccessGroups={userData.object_permission?.mcp_access_groups || []}
                    mcpToolPermissions={userData.object_permission?.mcp_tool_permissions || {}}
                    mcpToolsets={userData.object_permission?.mcp_toolsets || []}
                    accessToken={accessToken}
                  />
                </div>
              </div>
            )}
          </Card>
        </TabsContent>
        {canViewSavings && (
          <TabsContent value="savings">
            {activeTab === "savings" &&
              (userId.trim() ? (
                <ScopedSavingsTab
                  key={userId}
                  accessToken={accessToken}
                  scope={{ userId }}
                  activity={activityDateRange}
                  entityType="user"
                  scopeNote={i18n.t("userInfoView.savingsScopeNote", {
                    defaultValue: "Savings for this user across API keys and JWT-authenticated requests.",
                  })}
                />
              ) : (
                <p role="alert">
                  {i18n.t("userInfoView.savings-are-unavailable-because-this-user-ha", {
                    defaultValue: "Savings are unavailable because this user has no ID.",
                  })}
                </p>
              ))}
          </TabsContent>
        )}
        {canViewAutoRouterUsage && (
          <TabsContent value="auto-router-usage">
            {activeTab === "auto-router-usage" &&
              (userId.trim() ? (
                <AutoRouterUsageView
                  key={userId}
                  accessToken={accessToken}
                  userId={userId}
                  activity={activityDateRange}
                />
              ) : (
                <p role="alert">
                  {i18n.t("userInfoView.auto-router-usage-is-unavailable-because-thi", {
                    defaultValue: "Auto-router usage is unavailable because this user has no ID.",
                  })}
                </p>
              ))}
          </TabsContent>
        )}
      </Tabs>
      <OnboardingModal
        isInvitationLinkModalVisible={isInvitationLinkModalVisible}
        setIsInvitationLinkModalVisible={setIsInvitationLinkModalVisible}
        baseUrl={baseUrl || ""}
        invitationLinkData={invitationLinkData}
        modalType="resetPassword"
      />

      {/* Delete Team Member Modal */}
      <DeleteResourceModal
        isOpen={isRemoveTeamModalOpen}
        title={i18n.t("viewUsers.userInfoView.removeFromTeamTitle", { defaultValue: "Remove from Team" })}
        alertMessage={i18n.t("viewUsers.userInfoView.removeFromTeamAlert", {
          defaultValue: "Removing this user from the team will also delete any keys the user created for this team.",
        })}
        message={i18n.t("viewUsers.userInfoView.removeFromTeamMessage", {
          defaultValue: "Are you sure you want to remove this user from the team? This action cannot be undone.",
        })}
        resourceInformationTitle={i18n.t("viewUsers.userInfoView.teamMembershipTitle", {
          defaultValue: "Team Membership",
        })}
        resourceInformation={[
          {
            label: i18n.t("viewUsers.userInfoView.teamFormLabel", { defaultValue: "Team" }),
            value: teamToRemove?.team_alias || teamToRemove?.team_id,
          },
          {
            label: i18n.t("viewUsers.userInfoView.userIdLabel", { defaultValue: "User ID" }),
            value: userData?.user_id,
            code: true,
          },
          {
            label: i18n.t("viewUsers.userInfoView.emailLabel", { defaultValue: "Email" }),
            value: userData?.user_email,
          },
        ]}
        onCancel={handleRemoveTeamCancel}
        onOk={handleRemoveTeamConfirm}
        confirmLoading={isRemovingTeam}
      />

      {/* Add to Team Modal */}
      <Dialog
        open={isAddTeamModalOpen}
        onOpenChange={(open) => !open && setIsAddTeamModalOpen(false)}
        disablePointerDismissal={isAddingTeam}
      >
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>
              {i18n.t("viewUsers.userInfoView.addUserToTeamTitle", { defaultValue: "Add User to Team" })}
            </DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              handleAddTeamSubmit();
            }}
          >
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor={ADD_TEAM_FIELD_ID}>
                  {i18n.t("viewUsers.userInfoView.teamFormLabel", { defaultValue: "Team" })}
                </FieldLabel>
                <Combobox
                  items={availableTeamsForAdd}
                  value={selectedTeamOption}
                  onValueChange={(team: TeamOption | null) => setSelectedTeamId(team?.team_id ?? "")}
                  itemToStringLabel={(team: TeamOption) => team.team_alias}
                  isItemEqualToValue={(team: TeamOption, value: TeamOption) => team.team_id === value.team_id}
                >
                  <ComboboxInput
                    id={ADD_TEAM_FIELD_ID}
                    placeholder={i18n.t("viewUsers.userInfoView.selectTeamPlaceholder", {
                      defaultValue: "Select a team",
                    })}
                    className="w-full"
                  />
                  <ComboboxContent>
                    <ComboboxEmpty>
                      {i18n.t("commonComponents.teamDropdown.notFound", { defaultValue: "No teams found" })}
                    </ComboboxEmpty>
                    <ComboboxList>
                      {(team: TeamOption) => (
                        <ComboboxItem key={team.team_id} value={team} title={team.team_alias}>
                          {team.team_alias}
                        </ComboboxItem>
                      )}
                    </ComboboxList>
                  </ComboboxContent>
                </Combobox>
              </Field>

              <Field>
                <FieldLabel htmlFor={ADD_TEAM_ROLE_FIELD_ID}>
                  {i18n.t("viewUsers.userInfoView.memberRoleLabel", { defaultValue: "Member Role" })}
                </FieldLabel>
                <Select
                  items={MEMBER_ROLE_OPTIONS.map((option) => ({
                    value: option.value,
                    label: i18n.t(option.labelKey, { defaultValue: option.label }),
                  }))}
                  value={selectedRole}
                  onValueChange={(value) => value !== null && setSelectedRole(value)}
                >
                  <SelectTrigger id={ADD_TEAM_ROLE_FIELD_ID} className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MEMBER_ROLE_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value} title={option.value}>
                        <SimpleTooltip content={i18n.t(option.hintKey, { defaultValue: option.hint })}>
                          <span className="font-medium">{i18n.t(option.labelKey, { defaultValue: option.label })}</span>
                          <span className="ml-2 text-muted-foreground text-sm">
                            {i18n.t(option.hintKey, { defaultValue: option.hint })}
                          </span>
                        </SimpleTooltip>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </FieldGroup>

            <div className="text-right mt-4">
              <Button type="submit" disabled={isAddingTeam || !selectedTeamId} aria-busy={isAddingTeam}>
                {isAddingTeam
                  ? i18n.t("viewUsers.userInfoView.adding", { defaultValue: "Adding..." })
                  : i18n.t("viewUsers.userInfoView.addToTeam", { defaultValue: "Add to Team" })}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
