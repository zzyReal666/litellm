"use client";

import React, { useMemo } from "react";
import i18n from "@/lib/i18n";
import type { DailyData } from "@/components/UsagePage/types";
import { cn } from "@/lib/cva.config";
import { dailyTotals, formatCompact, formatLatency, formatUsd, type OverviewTotals } from "./overviewData";
import { PANEL_INSET_X, Sparkline, Stat } from "./Primitives";

const BRAND = "#2b3fd6";

interface UsageStatStripProps {
  results: readonly DailyData[];
  totals: OverviewTotals;
  loading: boolean;
  requestCountsPending: boolean;
  budget: number | null;
}

/** Spend, requests, tokens and averages for a range, each with a daily sparkline. */
export default function UsageStatStrip({
  results,
  totals,
  loading,
  requestCountsPending,
  budget,
}: UsageStatStripProps) {
  const daily = useMemo(() => dailyTotals(results), [results]);
  return (
    <div className="grid grid-cols-1 overflow-hidden rounded-xl border bg-card sm:grid-cols-2 lg:grid-cols-4 lg:divide-x">
      <StatCell trend={<Sparkline data={daily} dataKey="spend" color={BRAND} className="h-14" />}>
        <Stat
          label={i18n.t("usageStatStrip.spend", { defaultValue: "Spend" })}
          value={formatUsd(totals.spend)}
          pending={loading}
          hint={
            budget
              ? i18n.t("usageStatStrip.ofBudget", { defaultValue: "of {{amount}} budget", amount: formatUsd(budget) })
              : i18n.t("usageStatStrip.noBudget", { defaultValue: "No budget set" })
          }
        />
      </StatCell>
      <StatCell trend={<Sparkline data={daily} dataKey="requests" color={BRAND} className="h-14" />}>
        <Stat label={i18n.t("usageStatStrip.total-requests", { defaultValue: "Total Requests" })} value={totals.requests.toLocaleString()} pending={requestCountsPending} />
        {!requestCountsPending && (
          <div className="mt-0.5 flex gap-3 text-xs leading-4 text-muted-foreground">
            <span>
              <span className="text-success tabular-nums">{totals.successful.toLocaleString()}</span>{" "}
              {i18n.t("usageStatStrip.ok", { defaultValue: "ok" })}
            </span>
            <span>
              <span className={totals.failed > 0 ? "text-destructive tabular-nums" : "tabular-nums"}>
                {totals.failed.toLocaleString()}
              </span>{" "}
              {i18n.t("usageStatStrip.failed", { defaultValue: "failed" })}
            </span>
          </div>
        )}
      </StatCell>
      <StatCell trend={<Sparkline data={daily} dataKey="tokens" color={BRAND} className="h-14" />}>
        <Stat
          label={i18n.t("usageStatStrip.total-tokens", { defaultValue: "Total Tokens" })}
          value={loading ? null : formatCompact(totals.tokens)}
          exact={i18n.t("usageStatStrip.tokensExact", { defaultValue: "{{count}} tokens", count: totals.tokens.toLocaleString() })}
          pending={loading}
          hint={
            loading
              ? undefined
              : i18n.t("usageStatStrip.cacheRead", {
                  defaultValue: "{{count}} cache read",
                  count: formatCompact(totals.cacheReadTokens),
                })
          }
        />
      </StatCell>
      <StatCell>
        <div className="grid gap-3">
          <Stat label={i18n.t("usageStatStrip.avg-cost-request", { defaultValue: "Avg cost / request" })} value={formatUsd(totals.avgCostPerRequest, 4)} pending={loading} />
          <Stat
            label={i18n.t("usageStatStrip.avg-latency", { defaultValue: "Avg latency" })}
            value={totals.avgLatencyMs === null ? "—" : formatLatency(totals.avgLatencyMs)}
            pending={loading}
            hint={
              totals.successRate === null
                ? i18n.t("userSummary.noRate")
                : i18n.t("usageStatStrip.successRate", {
                    defaultValue: "{{rate}}% success rate",
                    rate: totals.successRate.toFixed(1),
                  })
            }
          />
        </div>
      </StatCell>
    </div>
  );
}

function StatCell({ children, trend }: { children: React.ReactNode; trend?: React.ReactNode }) {
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col justify-between gap-3 border-b py-4 last:border-b-0 lg:border-b-0",
        PANEL_INSET_X,
      )}
    >
      <div className="min-w-0">{children}</div>
      {trend}
    </div>
  );
}
