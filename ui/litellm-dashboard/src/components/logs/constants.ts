import i18n from "@/lib/i18n";

export const ERROR_CODE_OPTIONS: { label: string; value: string }[] = [
  { label: i18n.t("viewLogs.constants.errorCode400", { defaultValue: "400 - Bad Request" }), value: "400" },
  { label: i18n.t("viewLogs.constants.errorCode401", { defaultValue: "401 - Invalid Authentication" }), value: "401" },
  { label: i18n.t("viewLogs.constants.errorCode403", { defaultValue: "403 - Permission Denied" }), value: "403" },
  { label: i18n.t("viewLogs.constants.errorCode404", { defaultValue: "404 - Not Found" }), value: "404" },
  { label: i18n.t("viewLogs.constants.errorCode408", { defaultValue: "408 - Request Timeout" }), value: "408" },
  { label: i18n.t("viewLogs.constants.errorCode422", { defaultValue: "422 - Unprocessable Entity" }), value: "422" },
  { label: i18n.t("viewLogs.constants.errorCode429", { defaultValue: "429 - Rate Limited" }), value: "429" },
  { label: i18n.t("viewLogs.constants.errorCode500", { defaultValue: "500 - Internal Server Error" }), value: "500" },
  { label: i18n.t("viewLogs.constants.errorCode502", { defaultValue: "502 - Bad Gateway" }), value: "502" },
  { label: i18n.t("viewLogs.constants.errorCode503", { defaultValue: "503 - Service Unavailable" }), value: "503" },
  { label: i18n.t("viewLogs.constants.errorCode529", { defaultValue: "529 - Overloaded" }), value: "529" },
];

/** Call types that represent MCP tool invocations (shared across columns, index, drawer). */
export const MCP_CALL_TYPES = ["call_mcp_tool", "list_mcp_tools"];

/** Call types that represent agent/A2A requests (e.g. asend_message). */
export const AGENT_CALL_TYPES = ["asend_message"];

/** Call types that represent Batch API operations (creation and retrieval, sync and async). */
export const BATCH_CALL_TYPES = ["acreate_batch", "create_batch", "aretrieve_batch", "retrieve_batch"];

export const SPAN_TYPE_LABELS: Record<string, string> = {
  llm: "LLM",
  agent: i18n.t("viewLogs.filters.agent", { defaultValue: "Agent" }),
  mcp: "MCP",
  batch: i18n.t("viewLogs.filters.batch", { defaultValue: "Batch" }),
};

export const CREDENTIAL_LABELS: Record<string, string> = {
  true: i18n.t("viewLogs.filters.clientOauthToken", { defaultValue: "Client OAuth token" }),
  false: i18n.t("viewLogs.filters.configuredKey", { defaultValue: "Configured key" }),
};

export const QUICK_SELECT_OPTIONS: { label: string; value: number; unit: string }[] = [
  { label: i18n.t("viewLogs.constants.quickSelectLastMinute", { defaultValue: "Last Minute" }), value: 1, unit: "minutes" },
  { label: i18n.t("viewLogs.constants.quickSelectLast15Minutes", { defaultValue: "Last 15 Minutes" }), value: 15, unit: "minutes" },
  { label: i18n.t("viewLogs.constants.quickSelectLastHour", { defaultValue: "Last Hour" }), value: 1, unit: "hours" },
  { label: i18n.t("viewLogs.constants.quickSelectLast4Hours", { defaultValue: "Last 4 Hours" }), value: 4, unit: "hours" },
  { label: i18n.t("viewLogs.constants.quickSelectLast24Hours", { defaultValue: "Last 24 Hours" }), value: 24, unit: "hours" },
  { label: i18n.t("viewLogs.constants.quickSelectLast7Days", { defaultValue: "Last 7 Days" }), value: 7, unit: "days" },
];
