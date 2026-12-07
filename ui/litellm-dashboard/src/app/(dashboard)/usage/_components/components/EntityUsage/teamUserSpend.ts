import Papa from "papaparse";

import i18n from "@/lib/i18n";
import type { TeamUserSpendResponse } from "@/components/networking";

export type TeamUserSpendRow = TeamUserSpendResponse["results"][number];

export const NO_USER_LABEL = "(no user)";

export const userLabel = (row: TeamUserSpendRow): string => {
  const identity = row.user_email || row.user_alias;
  return identity || row.user_id || i18n.t("usagePage.teamUserSpend.noUser", { defaultValue: NO_USER_LABEL });
};

export const teamLabel = (row: TeamUserSpendRow): string => row.team_alias || row.team_id;

export const teamUserSpendRowId = (row: TeamUserSpendRow): string => `${row.team_id}\u0000${row.user_id}`;

export const sortBySpendDesc = (rows: readonly TeamUserSpendRow[]): TeamUserSpendRow[] =>
  [...rows].sort((a, b) => b.spend - a.spend || teamLabel(a).localeCompare(teamLabel(b)));

const header = (key: string, defaultValue: string): string => i18n.t(key, { defaultValue });

export const buildTeamUserSpendCsv = (response: TeamUserSpendResponse): string => {
  const headers = {
    startDate: header("shared.advancedDatePicker.startDate", "Start Date"),
    endDate: header("shared.advancedDatePicker.endDate", "End Date"),
    team: header("usagePage.teamUserSpend.colTeam", "Team"),
    teamId: header("molecules.modelsColumns.teamId", "Team ID"),
    user: header("usagePage.teamUserSpend.colUser", "User"),
    userId: header("user.userId", "User ID"),
    userEmail: header("perUserUsage.colUserEmail", "User Email"),
    spend: header("viewUsers.columns.spendUsd", "Spend (CNY)"),
    requests: header("usagePage.teamUserSpend.colRequests", "Requests"),
    successful: header("usagePage.teamUserSpend.colSuccessful", "Successful"),
    failed: header("usagePage.teamUserSpend.colFailed", "Failed"),
    promptTokens: header("chartsCategory.promptTokens", "Prompt Tokens"),
    completionTokens: header("chartsCategory.completionTokens", "Completion Tokens"),
    totalTokens: header("activityMetrics.totalTokens", "Total Tokens"),
  };
  return Papa.unparse(
    sortBySpendDesc(response.results).map((row) => ({
      [headers.startDate]: response.start_date,
      [headers.endDate]: response.end_date,
      [headers.team]: teamLabel(row),
      [headers.teamId]: row.team_id,
      [headers.user]: userLabel(row),
      [headers.userId]: row.user_id,
      [headers.userEmail]: row.user_email ?? "",
      [headers.spend]: row.spend,
      [headers.requests]: row.api_requests,
      [headers.successful]: row.successful_requests,
      [headers.failed]: row.failed_requests,
      [headers.promptTokens]: row.prompt_tokens,
      [headers.completionTokens]: row.completion_tokens,
      [headers.totalTokens]: row.total_tokens,
    })),
    { escapeFormulae: true },
  );
};

export const teamUserSpendCsvFileName = (response: TeamUserSpendResponse): string =>
  i18n.t("usagePage.teamUserSpend.csvFileName", {
    defaultValue: "team_user_spend_{{start}}_to_{{end}}.csv",
    start: response.start_date,
    end: response.end_date,
  });

export const downloadCsv = (csv: string, fileName: string): void => {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.URL.revokeObjectURL(url);
};
