"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { Copy } from "lucide-react";

import { DataTableSortHeader } from "@/components/shared/DataTable";
import { CellTooltip, DateCell, IdCell, MoneyCell, StatusBadge } from "@/components/shared/table_cells";
import { copyToClipboard, getSpendString } from "@/utils/dataUtils";
import i18n from "@/lib/i18n";

import { getProviderLogoAndName } from "../../provider_info_helpers";
import { getBatchIdFromRequestId, getBatchRequestCounts, isBatchCallType } from "../batchLogUtils";
import type { LogEntry } from "../types";
import { AGENT_CALL_TYPES, MCP_CALL_TYPES } from "../constants";
import { AgentBadge, AgentIcon, BatchBadge, LlmBadge, McpBadge, SparkleIcon, WrenchIcon } from "./TypeBadges";

export interface RequestLogsTableColumnsDeps {
  onKeyHashClick: (keyHash: string) => void;
  onSessionClick: (log: LogEntry) => void;
  resolveUserEmail?: (userId: string) => string | undefined;
}

const readMetaString = (metadata: Record<string, unknown> | undefined, key: string): string | undefined => {
  const value = metadata?.[key];
  return typeof value === "string" && value !== "" ? value : undefined;
};

const readMcpLogoUrl = (metadata: Record<string, unknown> | undefined): string | undefined => {
  const mcpMetadata = metadata?.["mcp_tool_call_metadata"];
  if (typeof mcpMetadata !== "object" || mcpMetadata === null) return undefined;
  const url = (mcpMetadata as Record<string, unknown>)["mcp_server_logo_url"];
  return typeof url === "string" && url !== "" ? url : undefined;
};

function RequestIdWithCallIdTooltip({ requestId, callId }: { requestId: string; callId: string }) {
  return (
    <span className="flex flex-col gap-0.5">
      <span>{requestId}</span>
      <span className="inline-flex items-center gap-1">
        <span>x-litellm-call-id: {callId}</span>
        <button
          type="button"
          aria-label={i18n.t("viewLogs.requestLogsTableColumns.copyCallIdAria", { defaultValue: "Copy x-litellm-call-id" })}
          className="shrink-0 cursor-pointer opacity-70 hover:opacity-100"
          onClick={(event) => {
            event.stopPropagation();
            void copyToClipboard(callId);
          }}
        >
          <Copy className="size-3" />
        </button>
      </span>
    </span>
  );
}

const getLogoUrl = (row: LogEntry, provider: string): string =>
  readMcpLogoUrl(row.metadata) ?? (provider ? getProviderLogoAndName(provider).logo : "");

function emptyValue(): string {
  return i18n.t("common.emptyValue", { defaultValue: "暂无" });
}

function TruncatedText({ value, tooltip }: { value: string | undefined; tooltip?: string }) {
  const display = value || emptyValue();
  return (
    <CellTooltip
      content={tooltip ?? display}
      trigger={<span className="max-w-[15ch] truncate block">{display}</span>}
    />
  );
}

function UserCell({ userId, email }: { userId: string | undefined; email: string | undefined }) {
  if (!userId || !email || email === userId) return <TruncatedText value={userId} />;
  return <TruncatedText value={email} tooltip={`${email} (${userId})`} />;
}

export const getRequestLogsTableColumns = ({
  onKeyHashClick,
  onSessionClick,
  resolveUserEmail = () => undefined,
}: RequestLogsTableColumnsDeps): ColumnDef<LogEntry>[] => [
  {
    id: "startTime",
    accessorKey: "startTime",
    header: ({ column }) => <DataTableSortHeader column={column} title={i18n.t("viewLogs.columns.colTime", { defaultValue: "Time" })} variant="dropdown-tristate" />,
    size: 200,
    enableSorting: true,
    cell: ({ row }) => <DateCell value={row.original.startTime} />,
  },
  {
    id: "type",
    header: i18n.t("viewLogs.columns.colType", { defaultValue: "Type" }),
    size: 90,
    enableSorting: false,
    meta: { skeleton: "badge" },
    cell: ({ row }) => {
      const log = row.original;
      const sessionCount = log.session_total_count || 1;
      const isMcp = MCP_CALL_TYPES.includes(log.call_type);
      const isAgent = AGENT_CALL_TYPES.includes(log.call_type);
      const sessionLlmCount = log.session_llm_count ?? (isMcp || isAgent ? 0 : sessionCount);
      const sessionAgentCount = log.session_agent_count ?? (isAgent ? sessionCount : 0);
      const sessionMcpCount = log.mcp_tool_call_count ?? (isMcp ? sessionCount : 0);

      if (isBatchCallType(log.call_type)) {
        return <BatchBadge />;
      }
      if (sessionCount <= 1) {
        if (isMcp) return <McpBadge />;
        if (isAgent) return <AgentBadge />;
        return <LlmBadge />;
      }

      const sessionTypeBadge = (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-info/10 text-info border border-info/20 rounded-full text-[11px] font-medium whitespace-nowrap">
          <SparkleIcon />
          <span>{sessionCount}</span>
          {sessionAgentCount > 0 && (
            <>
              <span className="text-info">·</span>
              <AgentIcon size={10} />
            </>
          )}
          {sessionMcpCount > 0 && (
            <>
              <span className="text-info">·</span>
              <WrenchIcon />
            </>
          )}
        </span>
      );

      const tooltipParts = [
        sessionLlmCount > 0 && i18n.t("viewLogs.requestLogsTableColumns.sessionLlmCount", { count: sessionLlmCount, defaultValue: `${sessionLlmCount} LLM` }),
        sessionAgentCount > 0 && i18n.t("viewLogs.requestLogsTableColumns.sessionAgentCount", { count: sessionAgentCount, defaultValue: `${sessionAgentCount} Agent` }),
        sessionMcpCount > 0 && i18n.t("viewLogs.requestLogsTableColumns.sessionMcpCount", { count: sessionMcpCount, defaultValue: `${sessionMcpCount} MCP` }),
        log.session_cache_hit_count != null && i18n.t("viewLogs.requestLogsTableColumns.cacheHitCount", { count: log.session_cache_hit_count, defaultValue: `${log.session_cache_hit_count} cache hit` }),
      ].filter(Boolean);
      return <CellTooltip content={tooltipParts.join(" • ")} trigger={sessionTypeBadge} />;
    },
  },
  {
    id: "status",
    header: i18n.t("viewLogs.columns.colStatus", { defaultValue: "Status" }),
    size: 100,
    enableSorting: false,
    meta: { skeleton: "badge" },
    cell: ({ row }) => {
      const status = row.original.status || readMetaString(row.original.metadata, "status") || i18n.t("viewLogs.columns.statusSuccess", { defaultValue: "Success" });
      const isSuccess = status.toLowerCase() !== "failure";
      const batchCounts = isSuccess ? getBatchRequestCounts(row.original.metadata) : undefined;
      if (batchCounts && batchCounts.failed > 0) {
        const total = batchCounts.successful + batchCounts.failed;
        return (
          <StatusBadge
            tone="warning"
            label={i18n.t("viewLogs.requestLogsTableColumns.batchSucceeded", { successful: batchCounts.successful, total, defaultValue: `${batchCounts.successful}/${total} succeeded` })}
            tooltip={i18n.t("viewLogs.requestLogsTableColumns.batchFailedTooltip", { failed: batchCounts.failed, total, defaultValue: `${batchCounts.failed} of ${total} batch requests failed` })}
          />
        );
      }
      return <StatusBadge tone={isSuccess ? "success" : "error"} label={isSuccess ? i18n.t("viewLogs.columns.statusSuccess", { defaultValue: "Success" }) : i18n.t("viewLogs.columns.statusFailure", { defaultValue: "Failure" })} />;
    },
  },
  {
    id: "session_id",
    accessorKey: "session_id",
    header: i18n.t("viewLogs.columns.colSessionId", { defaultValue: "Session ID" }),
    size: 120,
    enableSorting: false,
    cell: ({ row }) => <IdCell value={row.original.session_id} onClick={() => onSessionClick(row.original)} />,
  },
  {
    id: "request_id",
    accessorKey: "request_id",
    header: i18n.t("viewLogs.columns.colRequestId", { defaultValue: "Request ID" }),
    enableSorting: false,
    cell: ({ row }) => {
      const log = row.original;
      const batchId = isBatchCallType(log.call_type) ? getBatchIdFromRequestId(log.request_id) : undefined;
      if (batchId) {
        return (
          <div className="flex flex-col">
            <IdCell value={batchId} variant="plain" copyable tooltip={i18n.t("viewLogs.requestLogsTableColumns.batchRowTooltip", { batchId, requestId: log.request_id, defaultValue: `Batch ${batchId} (row: ${log.request_id})` })} />
            <span className="text-[10px] text-muted-foreground">{i18n.t("viewLogs.requestLogsTableColumns.batchCost", { defaultValue: "batch cost" })}</span>
          </div>
        );
      }
      const callId = log.litellm_call_id && log.litellm_call_id !== log.request_id ? log.litellm_call_id : null;
      return (
        <IdCell
          value={log.request_id}
          variant="plain"
          tooltip={callId ? <RequestIdWithCallIdTooltip requestId={log.request_id} callId={callId} /> : undefined}
        />
      );
    },
  },
  {
    id: "spend",
    accessorKey: "spend",
    header: ({ column }) => <DataTableSortHeader column={column} title={i18n.t("viewLogs.columns.colCost", { defaultValue: "Cost" })} variant="dropdown-tristate" />,
    size: 110,
    enableSorting: true,
    meta: { numeric: true, skeleton: "twoLine" },
    cell: ({ row }) => {
      const log = row.original;
      const mcpCount = log.mcp_tool_call_count || 0;
      const mcpSpend = log.mcp_tool_call_spend || 0;
      const isMultiCallSession = (log.session_total_count || 1) > 1;
      const sessionTotalSpend = isMultiCallSession ? log.session_total_spend : undefined;
      const spend = sessionTotalSpend ?? log.spend;
      const money = (
        <span>
          <MoneyCell value={spend} decimals={6} />
        </span>
      );

      return (
        <div className="flex flex-col items-end">
          {spend ? <CellTooltip content={`¥${String(spend)}`} trigger={money} /> : money}
          {sessionTotalSpend != null && <span className="text-[10px] text-muted-foreground">{i18n.t("viewLogs.requestLogsTableColumns.sessionTotal", { defaultValue: "session total" })}</span>}
          {mcpCount > 0 && mcpSpend > 0 && (
            <span className="text-[10px] text-warning">
              {i18n.t("viewLogs.columns.mcpCostNote", { spend: getSpendString(mcpSpend), count: mcpCount, defaultValue: `incl. ${getSpendString(mcpSpend)} from ${mcpCount} MCP` })}
            </span>
          )}
        </div>
      );
    },
  },
  {
    id: "request_duration_ms",
    accessorKey: "request_duration_ms",
    header: ({ column }) => <DataTableSortHeader column={column} title={i18n.t("viewLogs.columns.colDuration", { defaultValue: "Duration (s)" })} variant="dropdown-tristate" />,
    enableSorting: true,
    meta: { numeric: true },
    cell: ({ row }) => {
      const log = row.original;
      const isMultiCallSession = (log.session_total_count || 1) > 1;
      const sessionTotalMs = isMultiCallSession ? log.session_total_duration_ms : undefined;
      const ms = sessionTotalMs ?? log.request_duration_ms;
      if (ms == null) return <span>-</span>;
      return (
        <div className="flex flex-col items-end">
          <CellTooltip
            content={`${ms}ms`}
            trigger={<span className="max-w-[15ch] truncate inline-block">{(ms / 1000).toFixed(2)}</span>}
          />
          {sessionTotalMs != null && <span className="text-[10px] text-muted-foreground">{i18n.t("viewLogs.requestLogsTableColumns.sessionTotal", { defaultValue: "session total" })}</span>}
        </div>
      );
    },
  },
  {
    id: "ttft_ms",
    accessorKey: "completionStartTime",
    header: ({ column }) => <DataTableSortHeader column={column} title={i18n.t("viewLogs.columns.colTtft", { defaultValue: "TTFT (s)" })} variant="dropdown-tristate" />,
    enableSorting: true,
    meta: { numeric: true },
    cell: ({ row }) => {
      const log = row.original;
      const completionStartTime = log.completionStartTime;
      if (!completionStartTime) return <span>-</span>;
      if (completionStartTime === log.endTime) return <span>-</span>;
      const ttftMs = new Date(completionStartTime).getTime() - new Date(log.startTime).getTime();
      if (ttftMs <= 0) return <span>-</span>;
      return (
        <CellTooltip
          content={`${ttftMs}ms`}
          trigger={<span className="max-w-[15ch] truncate inline-block">{(ttftMs / 1000).toFixed(2)}</span>}
        />
      );
    },
  },
  {
    id: "team_alias",
    header: i18n.t("viewLogs.columns.colTeamName", { defaultValue: "Team Name" }),
    size: 150,
    enableSorting: false,
    cell: ({ row }) => <TruncatedText value={readMetaString(row.original.metadata, "user_api_key_team_alias")} />,
  },
  {
    id: "key_hash",
    header: i18n.t("viewLogs.columns.colKeyHash", { defaultValue: "Key Hash" }),
    size: 110,
    enableSorting: false,
    cell: ({ row }) => (
      <IdCell value={readMetaString(row.original.metadata, "user_api_key")} variant="plain" onClick={onKeyHashClick} />
    ),
  },
  {
    id: "key_alias",
    header: i18n.t("viewLogs.columns.colKeyAlias", { defaultValue: "Key Alias" }),
    size: 150,
    enableSorting: false,
    cell: ({ row }) => <TruncatedText value={readMetaString(row.original.metadata, "user_api_key_alias")} />,
  },
  {
    id: "model",
    accessorKey: "model",
    header: ({ column }) => <DataTableSortHeader column={column} title={i18n.t("viewLogs.columns.colModel", { defaultValue: "Model" })} variant="dropdown-tristate" />,
    size: 200,
    enableSorting: true,
    cell: ({ row }) => {
      const log = row.original;
      const provider = log.custom_llm_provider;
      const sessionModels = log.session_models ?? [];
      const modelNames = sessionModels.length > 0 ? sessionModels : [log.model ?? ""];
      const modelLabel = log.session_models_truncated ? `${modelNames.join(", ")}, ...` : modelNames.join(", ");
      const isSingleModel = modelNames.length === 1;
      return (
        <div className="flex items-center space-x-2">
          {provider && isSingleModel && (
            <img
              src={getLogoUrl(log, provider)}
              alt=""
              className="w-4 h-4"
              onError={(event) => {
                event.currentTarget.style.display = "none";
              }}
            />
          )}
          <CellTooltip
            content={modelLabel}
            trigger={
              <span className={isSingleModel ? "max-w-[15ch] truncate block" : "min-w-0 truncate block"}>
                {modelLabel}
              </span>
            }
          />
        </div>
      );
    },
  },
  {
    id: "total_tokens",
    accessorKey: "total_tokens",
    header: ({ column }) => <DataTableSortHeader column={column} title={i18n.t("viewLogs.columns.colTokens", { defaultValue: "Tokens" })} variant="dropdown-tristate" />,
    size: 140,
    enableSorting: true,
    meta: { numeric: true },
    cell: ({ row }) => {
      const log = row.original;
      const showSessionTotal = (log.session_total_count || 1) > 1 && log.session_total_tokens != null;
      const total = showSessionTotal ? log.session_total_tokens : log.total_tokens;
      const prompt = showSessionTotal ? log.session_total_prompt_tokens : log.prompt_tokens;
      const completion = showSessionTotal ? log.session_total_completion_tokens : log.completion_tokens;
      return (
        <div className="flex flex-col items-end">
          <span className="text-sm">
            {String(total || "0")}
            <span className="text-muted-foreground text-xs ml-1">
              ({String(prompt || "0")}+{String(completion || "0")})
            </span>
          </span>
          {showSessionTotal && <span className="text-[10px] text-muted-foreground">{i18n.t("viewLogs.requestLogsTableColumns.sessionTotal", { defaultValue: "session total" })}</span>}
        </div>
      );
    },
  },
  {
    id: "user",
    accessorKey: "user",
    header: i18n.t("viewLogs.columns.colInternalUser", { defaultValue: "Internal User" }),
    size: 150,
    enableSorting: false,
    cell: ({ row }) => (
      <UserCell
        userId={row.original.user}
        email={row.original.user ? resolveUserEmail(row.original.user) : undefined}
      />
    ),
  },
  {
    id: "end_user",
    accessorKey: "end_user",
    header: i18n.t("viewLogs.columns.colEndUser", { defaultValue: "End User" }),
    size: 140,
    enableSorting: false,
    cell: ({ row }) => <TruncatedText value={row.original.end_user} />,
  },
  {
    id: "request_tags",
    accessorKey: "request_tags",
    header: i18n.t("viewLogs.columns.colTags", { defaultValue: "Tags" }),
    size: 150,
    enableSorting: false,
    meta: { skeleton: "chips" },
    cell: ({ row }) => {
      const tags = row.original.request_tags;
      if (!tags || Object.keys(tags).length === 0) return emptyValue();

      const tagEntries = Object.entries(tags);
      const formatTag = ([key, value]: [string, unknown]) =>
        /^\d+$/.test(key) ? String(value) : `${key}: ${String(value)}`;
      const remainingCount = tagEntries.length - 1;

      return (
        <div className="flex flex-wrap gap-1">
          <CellTooltip
            content={
              <div className="flex flex-col gap-1">
                {tagEntries.map(([key, value]) => (
                  <span key={key}>{formatTag([key, value])}</span>
                ))}
              </div>
            }
            trigger={
              <span className="px-2 py-1 bg-muted rounded-full text-xs">
                {formatTag(tagEntries[0])}
                {remainingCount > 0 && ` +${remainingCount}`}
              </span>
            }
          />
        </div>
      );
    },
  },
];
