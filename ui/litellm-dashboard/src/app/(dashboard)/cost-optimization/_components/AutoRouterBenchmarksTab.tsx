"use client";

import i18n from "@/lib/i18n";
import { useTranslation } from "react-i18next";
import React, { useState } from "react";

import type { AutoRouterDeployment } from "@/app/(dashboard)/hooks/models/useModels";
import { useAutoRouters } from "@/app/(dashboard)/hooks/models/useModels";
import AdvancedDatePicker from "@/components/shared/advanced_date_picker";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SimpleTooltip, Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { ApiError } from "@/lib/http/client";
import { formatNumberWithCommas } from "@/utils/dataUtils";

import {
  ALL_ROUTERS,
  bucketRows,
  bucketTurnsTotal,
  durationLabel,
  groupKey,
  expiredMissShare,
  groupLabel,
  pctLabel,
  viewFor,
  viewGroup,
  type AutoRouterBenchmarksResponse,
  type AutoRouterCacheStats,
  type BenchmarkView,
  type BucketRow,
} from "./autoRouterBenchmarks";
import { classificationRatePer1kTurns, formatRangeLabel, usd } from "./costOptimizationUtils";
import AutoRouterSummaryTable from "./AutoRouterSummaryTable";
import ShadowEvalSection from "./ShadowEvalSection";
import TierTurnsChart from "./TierTurnsChart";
import { useAutoRouterBenchmarks } from "./useAutoRouterBenchmarks";
import { DailyActivityRange } from "./useDailyActivityRange";

const Message: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p className="py-8 text-center text-sm text-muted-foreground">{children}</p>
);

const Metric: React.FC<{ label: string; value: string; hint?: string }> = ({ label, value, hint }) => (
  <Card size="sm">
    <CardHeader>
      <CardTitle className="text-sm font-normal text-muted-foreground">{label}</CardTitle>
    </CardHeader>
    <CardContent className="flex flex-wrap items-baseline gap-2">
      <p className="text-3xl font-semibold text-foreground">{value}</p>
      {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
    </CardContent>
  </Card>
);

const SpendRow: React.FC<{ label: string; value: string; hint?: string; subdued?: boolean; tooltip?: string }> = ({
  label,
  value,
  hint,
  subdued,
  tooltip,
}) => (
  <dl className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-2">
    <dt className="flex min-w-0 flex-wrap items-baseline gap-x-2 text-sm text-muted-foreground">
      {label}
      {tooltip && <SimpleTooltip content={tooltip} />}
      {hint && <span className="text-xs">{hint}</span>}
    </dt>
    <dd
      className={`min-w-0 break-all tabular-nums ${subdued ? "text-sm font-normal text-muted-foreground" : "text-base font-semibold text-foreground"}`}
    >
      {value}
    </dd>
  </dl>
);

const HeroCard: React.FC<{ view: BenchmarkView }> = ({ view }) => {
  const { t } = useTranslation();
  const stats = view.stats;
  const cheaper = stats.saved_pct != null && stats.saved_pct >= 0;
  const classifierCost = stats.baseline_spend == null ? null : stats.savings_estimated_classifier_cost ?? null;
  const comparedAll = stats.savings_estimated_turns === stats.turns;
  return (
    <Card
      className="overflow-hidden py-0"
      role="region"
      aria-label={i18n.t("costOptimization.autoRouterBenchmarks.savingsAria", { defaultValue: "Auto-router savings" })}
    >
      <div className="grid md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex flex-col items-center justify-center gap-2 p-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {t("costOptimization.autoRouterBenchmarks.totalEstimatedSavings", {
              defaultValue: "Total estimated savings",
            })}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <p className="min-w-0 break-all text-center text-4xl font-semibold tracking-tight text-foreground xl:text-6xl">
              {stats.saved_spend == null
                ? t("costOptimization.autoRouterBenchmarks.unavailable", { defaultValue: "Unavailable" })
                : usd(stats.saved_spend)}
            </p>
            {stats.saved_pct != null && (
              <Badge
                variant="secondary"
                className={`h-6 px-2.5 text-sm ${cheaper ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive"}`}
              >
                {stats.saved_pct !== 0 && (cheaper ? "-" : "+")}
                {Math.abs(stats.saved_pct).toFixed(0)}%
              </Badge>
            )}
          </div>
          {stats.baseline_spend != null && !comparedAll && (
            <p className="text-center text-xs text-muted-foreground">
              {i18n.t("costOptimization.autoRouterBenchmarks.comparedOn", {
                defaultValue: "Compared on {{done}} of {{total}} requests; adaptive and quality routers are excluded",
                done: stats.savings_estimated_turns.toLocaleString(),
                total: stats.turns.toLocaleString(),
              })}
            </p>
          )}
          {stats.unattributed_saved_spend != null && (
            <p className="text-center text-xs text-muted-foreground">
              {i18n.t("costOptimization.autoRouterBenchmarks.perRouterDiffers", {
                defaultValue:
                  "Per-router records differ from recorded savings by {{amount}}, for example history from before per-router tracking, so the baseline comparison is unavailable",
                amount: usd(Math.abs(stats.unattributed_saved_spend)),
              })}
            </p>
          )}
        </div>

        <div className="flex flex-col justify-center border-t p-6 md:border-t-0 md:border-l">
          <SpendRow
            label={t("costOptimization.autoRouterBenchmarks.actualAutoRouterSpend", {
              defaultValue: "Actual auto-router spend",
            })}
            value={
              stats.baseline_spend == null
                ? t("costOptimization.autoRouterBenchmarks.unavailable", { defaultValue: "Unavailable" })
                : usd(stats.savings_estimated_actual_spend)
            }
            tooltip={i18n.t("costOptimization.autoRouterBenchmarks.actualSpendTooltip", {
              defaultValue:
                "Auto-routed spend in the range, including classification costs, for complexity routers. Adaptive and quality routers are excluded. Baseline is this spend plus recorded savings.",
            })}
          />
          <div className="mb-3 border-l-2 pl-4">
            <SpendRow
              subdued
              label={t("costOptimization.autoRouterBenchmarks.llmSpend", { defaultValue: "LLM spend" })}
              value={
                classifierCost == null
                  ? t("costOptimization.autoRouterBenchmarks.unavailable", { defaultValue: "Unavailable" })
                  : usd(stats.savings_estimated_actual_spend - classifierCost)
              }
            />
            <SpendRow
              subdued
              label={t("costOptimization.autoRouterBenchmarks.classificationCost", {
                defaultValue: "Classification cost",
              })}
              value={
                classifierCost == null
                  ? t("costOptimization.autoRouterBenchmarks.unavailable", { defaultValue: "Unavailable" })
                  : usd(classifierCost)
              }
              hint={
                classifierCost == null
                  ? undefined
                  : classificationRatePer1kTurns(classifierCost, stats.savings_estimated_turns, t)
              }
            />
          </div>
          {stats.baseline_spend != null && classifierCost == null && (
            <p className="mb-3 text-xs text-muted-foreground">
              {t("costOptimization.autoRouterBenchmarks.breakdownUnavailable", {
                defaultValue: "Breakdown unavailable because some usage predates classification-cost tracking.",
              })}
            </p>
          )}
          <Separator />
          <SpendRow
            label={i18n.t("costOptimization.autoRouterBenchmarks.estimatedBaselineSpend", {
              defaultValue: "Estimated baseline spend",
            })}
            value={
              stats.baseline_spend == null
                ? t("costOptimization.autoRouterBenchmarks.unavailable", { defaultValue: "Unavailable" })
                : usd(stats.baseline_spend)
            }
          />
        </div>
      </div>
    </Card>
  );
};

const StackedTurnBar: React.FC<{ buckets: BucketRow[] }> = ({ buckets }) => {
  const { t } = useTranslation();
  const segments = buckets.filter((b) => b.turns > 0);
  return (
    <div className="flex flex-col gap-1">
      <div
        className={`flex h-2.5 w-full gap-0.5 overflow-hidden rounded-sm ${segments.length === 0 ? "bg-muted" : ""}`}
        role="img"
        aria-label={t("costOptimization.autoRouterBenchmarks.shareOfTurnsByBucket", {
          defaultValue: "Share of turns by bucket",
        })}
      >
        {segments.map((b) => (
          <div
            key={b.key}
            className={`${b.fill} first:rounded-l-sm last:rounded-r-sm`}
            style={{ width: `${b.sharePct}%` }}
            title={i18n.t("costOptimization.autoRouterBenchmarks.bucketTurnsTitle", {
              defaultValue: "{{label}}: {{turns}} turns",
              label: i18n.t(b.labelKey, { defaultValue: b.label }),
              turns: b.turns.toLocaleString(),
            })}
          />
        ))}
      </div>
      <div className="flex w-full gap-0.5 text-[11px] text-muted-foreground">
        {segments.map((b) => (
          <span key={b.key} className="whitespace-nowrap" style={{ width: `${b.sharePct}%` }}>
            {b.sharePct}%
          </span>
        ))}
      </div>
    </div>
  );
};

const BucketTable: React.FC<{ buckets: BucketRow[] }> = ({ buckets }) => (
  <Table className="border-b">
    <TableHeader>
      <TableRow className="hover:bg-transparent">
        <TableHead className="text-[11px] uppercase tracking-wide">
          {i18n.t("costOptimization.autoRouterBenchmarks.colBucket", { defaultValue: "Bucket" })}
        </TableHead>
        <TableHead className="text-right text-[11px] uppercase tracking-wide">
          {i18n.t("costOptimization.autoRouterBenchmarks.colTurns", { defaultValue: "Turns" })}
        </TableHead>
        <TableHead className="w-1/2" />
        <TableHead className="text-right text-[11px] uppercase tracking-wide">
          {i18n.t("costOptimization.autoRouterBenchmarks.colHitRate", { defaultValue: "Hit rate" })}
        </TableHead>
      </TableRow>
    </TableHeader>
    <TableBody>
      {buckets.map((b) => (
        <TableRow key={b.key} className="hover:bg-transparent">
          <TableCell className="text-foreground">
            <span className="flex items-center gap-2">
              <span className={`inline-block size-2 shrink-0 rounded-sm ${b.fill}`} aria-hidden />
              <span>
                {i18n.t(b.labelKey, { defaultValue: b.label })}
                <span className="block text-xs font-normal text-muted-foreground">
                  {i18n.t(b.sublabelKey, { defaultValue: b.sublabel })}
                </span>
              </span>
            </span>
          </TableCell>
          <TableCell className="text-right align-middle tabular-nums text-foreground">
            {b.turns.toLocaleString()}
          </TableCell>
          <TableCell className="align-middle">
            <div className="h-1.5 w-full rounded-full bg-muted">
              <div className="h-full rounded-full bg-foreground" style={{ width: `${b.hitRatePct}%` }} aria-hidden />
            </div>
          </TableCell>
          <TableCell className="text-right align-middle font-medium tabular-nums text-foreground">
            {pctLabel(b.hitRatePct)}
          </TableCell>
        </TableRow>
      ))}
    </TableBody>
  </Table>
);

const CachingCard: React.FC<{ cache: AutoRouterCacheStats }> = ({ cache }) => {
  const { t } = useTranslation();
  const buckets = bucketRows(cache);
  const total = bucketTurnsTotal(cache);
  const expiredMissPct = expiredMissShare(cache);
  return (
    <Card className="overflow-hidden py-0">
      <div className="grid lg:grid-cols-[1fr_3fr]">
        <div className="flex flex-col border-b p-6 lg:border-b-0 lg:border-r">
          <div className="flex flex-1 flex-col justify-center gap-3">
            <p className="text-sm text-muted-foreground">
              {t("costOptimization.autoRouterBenchmarks.cacheHitRate", { defaultValue: "Cache hit rate" })}
            </p>
            <p className="text-5xl font-semibold tracking-tight text-foreground">{pctLabel(cache.hit_rate_pct)}</p>
          </div>
          {expiredMissPct === null ? null : (
            <TooltipProvider delay={200}>
              <Tooltip>
                <TooltipTrigger
                  render={
                    <button
                      type="button"
                      className="flex w-full cursor-default items-baseline justify-between gap-2 border-t pt-3 text-left"
                    />
                  }
                >
                  <span className="text-sm text-muted-foreground underline decoration-dotted underline-offset-2">
                    {t("costOptimization.autoRouterBenchmarks.expiredMiss", { defaultValue: "Expired-miss" })}
                  </span>
                  <span className="font-medium tabular-nums text-foreground">{pctLabel(expiredMissPct)}</span>
                </TooltipTrigger>
                <TooltipContent className="max-w-64">
                  {i18n.t("costOptimization.autoRouterBenchmarks.expiredMissHint", {
                    defaultValue:
                      "share of all measured turns that missed cache because a return to an earlier tier came after its TTL lapsed",
                  })}
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )}
        </div>

        <div className="flex flex-col gap-3 p-6">
          <div className="flex items-baseline justify-between">
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
              {t("costOptimization.autoRouterBenchmarks.shareOfTurns", { defaultValue: "Share of turns" })}
            </p>
            <p className="text-xs text-muted-foreground">
              <span className="text-lg font-semibold tabular-nums text-foreground">{total.toLocaleString()}</span>{" "}
              {i18n.t("costOptimization.autoRouterBenchmarks.turnsMeasuredSuffix", { defaultValue: "turns measured" })}
            </p>
          </div>
          <StackedTurnBar buckets={buckets} />
          <BucketTable buckets={buckets} />
          {cache.unordered_turns > 0 && (
            <p className="text-xs text-muted-foreground">
              {i18n.t("costOptimization.autoRouterBenchmarks.unorderedTurns", {
                defaultValue: "{{turns}} turns arrived out of order across pods and are not bucketed",
                turns: cache.unordered_turns.toLocaleString(),
              })}
            </p>
          )}
        </div>
      </div>
    </Card>
  );
};

interface BenchmarksBodyProps {
  isPending: boolean;
  error: unknown;
  data: AutoRouterBenchmarksResponse | undefined;
  selectedKey: string;
  autoRouters: readonly AutoRouterDeployment[];
}

const BenchmarksBody: React.FC<BenchmarksBodyProps> = ({ isPending, error, data, selectedKey, autoRouters }) => {
  const { t } = useTranslation();
  if (isPending)
    return (
      <Message>
        {t("costOptimization.autoRouterBenchmarks.loadingUsage", { defaultValue: "Loading auto-router usage..." })}
      </Message>
    );
  if (error instanceof ApiError && error.status === 403) {
    return (
      <Message>
        {t("costOptimization.autoRouterBenchmarks.adminOnly", {
          defaultValue: "Auto-router usage is visible to proxy admin roles only",
        })}
      </Message>
    );
  }
  if (error || !data)
    return (
      <Message>
        {t("costOptimization.autoRouterBenchmarks.unavailableNow", {
          defaultValue: "Auto-router usage is unavailable right now",
        })}
      </Message>
    );

  const view = viewFor(data, selectedKey);
  const stats = view.stats;
  return (
    <>
      <HeroCard view={view} />

      <TierTurnsChart view={view} autoRouters={autoRouters} />

      <p className="text-xs text-muted-foreground">
        {i18n.t("costOptimization.autoRouterBenchmarks.savingsAndSpendNote", {
          defaultValue:
            "Savings and spend count requests on the selected UTC days. Actual spend covers every request on complexity routers, including LLM classification cost. Baseline is actual spend plus recorded savings, so savings can be zero or negative.",
        })}
      </p>

      <p className="text-xs text-muted-foreground">
        {i18n.t("costOptimization.autoRouterBenchmarks.sessionMetricsNote", {
          defaultValue:
            "Session metrics cover every session that overlaps the range, including its turns outside the range.",
        })}
      </p>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Metric
          label={t("costOptimization.autoRouterBenchmarks.avgTurnsPerSession", {
            defaultValue: "Avg turns per session",
          })}
          value={
            stats.avg_turns_per_session == null
              ? t("costOptimization.autoRouterBenchmarks.unavailable", { defaultValue: "Unavailable" })
              : stats.avg_turns_per_session.toFixed(1)
          }
          hint={i18n.t("costOptimization.autoRouterBenchmarks.sessionsSuffix", {
            defaultValue: "· {{sessions}} sessions",
            sessions: stats.sessions.toLocaleString(),
          })}
        />
        <Metric
          label={t("costOptimization.autoRouterBenchmarks.avgSessionLength", { defaultValue: "Avg session length" })}
          value={
            stats.avg_session_seconds == null
              ? t("costOptimization.autoRouterBenchmarks.unavailable", { defaultValue: "Unavailable" })
              : durationLabel(stats.avg_session_seconds)
          }
        />
        <Metric
          label={t("costOptimization.autoRouterBenchmarks.avgTokensPerSession", {
            defaultValue: "Avg tokens per session",
          })}
          value={
            stats.avg_tokens_per_session == null
              ? t("costOptimization.autoRouterBenchmarks.unavailable", { defaultValue: "Unavailable" })
              : formatNumberWithCommas(stats.avg_tokens_per_session, 1, true)
          }
        />
      </div>

      <AutoRouterSummaryTable groups={data.groups} selectedGroup={viewGroup(view)} />

      <div className="space-y-4">
        <div className="flex flex-wrap items-baseline gap-2">
          <h3 className="text-lg font-semibold text-foreground">
            {t("costOptimization.autoRouterBenchmarks.autoRouterPromptCaching", {
              defaultValue: "Auto-router prompt caching",
            })}
          </h3>
          <p className="text-xs text-muted-foreground">
            {t("costOptimization.autoRouterBenchmarks.bucketRule", {
              defaultValue: "every turn falls in exactly one bucket, by what the router did",
            })}
          </p>
        </div>
        <CachingCard cache={stats.cache} />
      </div>
    </>
  );
};

interface AutoRouterBenchmarksTabProps {
  accessToken: string | null;
  activity: Pick<DailyActivityRange, "dateValue" | "onDateChange">;
  apiKey?: string;
  userId?: string;
}

export const AutoRouterUsageView: React.FC<AutoRouterBenchmarksTabProps> = ({
  accessToken,
  activity,
  apiKey,
  userId,
}) => {
  const { dateValue, onDateChange } = activity;
  const { data, isPending, error } = useAutoRouterBenchmarks(accessToken, dateValue, apiKey, userId);
  const [selectedKey, setSelectedKey] = useState<string>(ALL_ROUTERS);
  const { data: autoRouters } = useAutoRouters();

  const groups = data?.groups ?? [];
  const selectedView = data ? viewFor(data, selectedKey) : null;
  const selectedLabel = selectedView?.labelKey
    ? i18n.t(selectedView.labelKey, { defaultValue: selectedView.label })
    : selectedView?.label ??
      i18n.t("costOptimization.autoRouterBenchmarks.allAutoRouters", { defaultValue: "All auto-routers" });
  const rangeLabel = formatRangeLabel(dateValue.from, dateValue.to);

  return (
    <div className="w-full space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold text-foreground">
            {i18n.t("templates.keyInfoView.tabAutoRouterUsage", { defaultValue: "Auto-router usage" })}
          </h2>
          {rangeLabel && (
            <p className="mt-1 text-sm text-muted-foreground">
              {i18n.t("costOptimization.autoRouterBenchmarks.utcSuffix", {
                range: rangeLabel,
                defaultValue: "{{range}} (UTC)",
              })}
            </p>
          )}
        </div>
        <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-center">
          <AdvancedDatePicker value={dateValue} onValueChange={onDateChange} />
          <div className="w-full sm:w-64">
            <Select value={selectedKey} onValueChange={(value: string | null) => setSelectedKey(value ?? ALL_ROUTERS)}>
              <SelectTrigger className="w-full">
                <SelectValue>{selectedLabel}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_ROUTERS}>
                  {i18n.t("costOptimization.autoRouterBenchmarks.allAutoRouters", { defaultValue: "All auto-routers" })}
                </SelectItem>
                {groups.map((g) => (
                  <SelectItem key={groupKey(g)} value={groupKey(g)}>
                    {groupLabel(g, groups)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      {userId && (
        <p className="text-sm text-muted-foreground">
          {i18n.t("costOptimization.autoRouterBenchmarks.userUsageNote", {
            defaultValue:
              "Usage for this user across API keys and JWT-authenticated requests. Older sessions recorded without a user ID are not included.",
          })}
        </p>
      )}
      <BenchmarksBody
        isPending={isPending}
        error={error}
        data={data}
        selectedKey={selectedKey}
        autoRouters={autoRouters ?? []}
      />
    </div>
  );
};

const AutoRouterBenchmarksTab: React.FC<AutoRouterBenchmarksTabProps> = ({ accessToken, activity }) => {
  const { t } = useTranslation();
  const [visitedTabs, setVisitedTabs] = useState<readonly string[]>(["usage"]);

  const handleTabChange = (value: unknown) => {
    if (typeof value !== "string") {
      return;
    }

    setVisitedTabs((currentTabs) => (currentTabs.includes(value) ? currentTabs : [...currentTabs, value]));
  };

  return (
    <Tabs defaultValue="usage" onValueChange={handleTabChange} className="w-full gap-4">
      <TabsList>
        <TabsTrigger value="usage" className="px-3">
          {t("nav.usage", { defaultValue: "Usage" })}
        </TabsTrigger>
        <TabsTrigger value="shadow-evals" className="px-3">
          {t("costOptimization.autoRouterBenchmarks.tabShadowEvals", { defaultValue: "Shadow Evals" })}
        </TabsTrigger>
      </TabsList>

      <TabsContent value="usage" keepMounted={visitedTabs.includes("usage")}>
        <AutoRouterUsageView accessToken={accessToken} activity={activity} />
      </TabsContent>
      <TabsContent value="shadow-evals" keepMounted={visitedTabs.includes("shadow-evals")}>
        <ShadowEvalSection />
      </TabsContent>
    </Tabs>
  );
};

export default AutoRouterBenchmarksTab;
