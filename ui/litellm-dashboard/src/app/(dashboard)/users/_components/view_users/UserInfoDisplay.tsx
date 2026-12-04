import i18n from "@/lib/i18n";
import { teamInfoCall } from "@/components/networking";
import { cn } from "@/lib/cva.config";
import { formatNumberWithCommas } from "@/utils/dataUtils";

/** Team info used for display in user detail view */
export interface TeamDisplayInfo {
  team_id: string;
  team_alias: string | null;
}

export const MEMBER_ROLE_OPTIONS = [
  {
    value: "user",
    labelKey: "defaultUserSettings.displayValues.userRoleOption",
    label: "User",
    hintKey: "viewUsers.userInfoView.roleUserDesc",
    hint: "- Can view team info, but not manage it",
  },
  {
    value: "admin",
    labelKey: "defaultUserSettings.displayValues.adminRoleOption",
    label: "Admin",
    hintKey: "viewUsers.userInfoView.roleAdminDesc",
    hint: "- Can create team keys, add members, and manage settings",
  },
] as const;

const PERSONAL_MODEL_LABELS: Readonly<Record<string, () => string>> = {
  "all-proxy-models": () => i18n.t("viewUsers.userInfoView.allProxyModels", { defaultValue: "All proxy models" }),
  "no-default-models": () => i18n.t("userEditView.noDefaultModels", { defaultValue: "No Default Models" }),
};

export const personalModelLabel = (model: string): string => PERSONAL_MODEL_LABELS[model]?.() ?? model;

export const fetchTeamDetails = async (accessToken: string, teamIds: string[]): Promise<TeamDisplayInfo[]> => {
  const teamDetails = await Promise.all(
    teamIds.map(async (teamId) => {
      try {
        const teamData = await teamInfoCall(accessToken, teamId);
        return { team_id: teamId, team_alias: teamData?.team_info?.team_alias || null };
      } catch {
        return { team_id: teamId, team_alias: null };
      }
    }),
  );
  return teamDetails;
};

export const budgetSummary = (maxBudget: number | null | undefined): string =>
  i18n.t("projects.projectDetailsPage.budgetOf", {
    budget:
      maxBudget !== null && maxBudget !== undefined
        ? formatNumberWithCommas(maxBudget, 2)
        : i18n.t("viewUsers.userInfoView.unlimitedBudget", { defaultValue: "Unlimited" }),
    defaultValue: "of ¥{{budget}} budget",
  });

interface AmountTextProps {
  value: number | null | undefined;
  decimals?: number;
  className?: string;
}

export const AmountText = ({ value, decimals = 2, className }: AmountTextProps) => {
  const formatted = `¥${formatNumberWithCommas(value ?? 0, decimals)}`;
  return (
    <span className={cn("block max-w-full truncate tabular-nums", className)} title={formatted}>
      {formatted}
    </span>
  );
};
