"use client";

import { useState } from "react";
import i18n from "@/lib/i18n";
import { HIDE_AUDIT_LOGS_TAB, HIDE_DELETED_KEYS_TAB, HIDE_DELETED_TEAMS_TAB } from "@/lib/hiddenProductEntries";
import useAuthorized from "@/app/(dashboard)/hooks/useAuthorized";
import useCan from "@/app/(dashboard)/hooks/useCan";
import DeletedKeysPage from "@/components/DeletedKeysPage/DeletedKeysPage";
import DeletedTeamsPage from "@/components/DeletedTeamsPage/DeletedTeamsPage";
import AuditLogsPanel from "@/components/logs/audit/AuditLogsPanel";
import RequestLogsPanel from "@/components/logs/request/RequestLogsPanel";
import { Page, PageTabs, PageTabsList, PageTabsTrigger, PageTabsContent } from "@/components/shared/Page";
import { UiLoadingSpinner } from "@/components/ui/ui-loading-spinner";

type LogsTab = "request logs" | "audit logs" | "deleted keys" | "deleted teams";

export default function LogsPage() {
  const { accessToken, userRole, userId, token, premiumUser } = useAuthorized();
  const [activeTab, setActiveTab] = useState<LogsTab>("request logs");
  const canViewAuditLogs = useCan("viewAuditLogs");
  const canViewDeletedTeams = useCan("viewDeletedTeams");

  const credentialsPending = !accessToken || !token;
  const identityPending = !userRole || !userId;

  if (credentialsPending || identityPending) {
    return (
      <div role="status" aria-busy="true" aria-label="Loading" className="flex h-64 items-center justify-center">
        <UiLoadingSpinner className="size-8 text-primary" />
      </div>
    );
  }

  return (
    <Page className="h-full">
      <PageTabs value={activeTab} onValueChange={(value: LogsTab) => setActiveTab(value)}>
        <PageTabsList>
          <PageTabsTrigger value="request logs">{i18n.t("logsPage.request-logs", { defaultValue: "Request Logs" })}</PageTabsTrigger>
          {canViewAuditLogs && !HIDE_AUDIT_LOGS_TAB && <PageTabsTrigger value="audit logs">{i18n.t("logsPage.audit-logs", { defaultValue: "Audit Logs" })}</PageTabsTrigger>}
          {!HIDE_DELETED_KEYS_TAB && <PageTabsTrigger value="deleted keys">{i18n.t("logsPage.deleted-keys", { defaultValue: "Deleted Keys" })}</PageTabsTrigger>}
          {canViewDeletedTeams && !HIDE_DELETED_TEAMS_TAB && <PageTabsTrigger value="deleted teams">{i18n.t("logsPage.deleted-teams", { defaultValue: "Deleted Teams" })}</PageTabsTrigger>}
        </PageTabsList>

        <PageTabsContent value="request logs" keepMounted>
          <RequestLogsPanel
            accessToken={accessToken}
            token={token}
            userRole={userRole}
            userID={userId}
            isActive={activeTab === "request logs"}
          />
        </PageTabsContent>
        {canViewAuditLogs && !HIDE_AUDIT_LOGS_TAB && (
          <PageTabsContent value="audit logs" keepMounted>
            <AuditLogsPanel
              accessToken={accessToken}
              token={token}
              userRole={userRole}
              userID={userId}
              premiumUser={premiumUser ?? false}
              isActive={activeTab === "audit logs"}
            />
          </PageTabsContent>
        )}
        {!HIDE_DELETED_KEYS_TAB && (
          <PageTabsContent value="deleted keys" keepMounted>
            <DeletedKeysPage />
          </PageTabsContent>
        )}
        {canViewDeletedTeams && !HIDE_DELETED_TEAMS_TAB && (
          <PageTabsContent value="deleted teams" keepMounted>
            <DeletedTeamsPage />
          </PageTabsContent>
        )}
      </PageTabs>
    </Page>
  );
}
