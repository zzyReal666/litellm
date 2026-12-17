import { useTranslation } from "react-i18next";
import React, { useMemo } from "react";
import { ChartColumnStacked } from "lucide-react";
import { BarChart, type ChartTooltipProps } from "@/components/shared/charts";
import { MetricWithMetadata } from "@/components/UsagePage/types";
import { Panel } from "../../overview/Primitives";

interface EndpointUsageBarChartProps {
  endpointData?: Record<string, MetricWithMetadata>;
}

const SUCCESS_COLOR = "#2b3fd6";
const FAILED_COLOR = "#ef4444";
const CATEGORIES = ["Successful", "Failed"] as const;
const COLORS = [SUCCESS_COLOR, FAILED_COLOR] as const;

const valueFormatter = (value: number) => value.toLocaleString();

export const EndpointUsageTooltip = ({
  active,
  payload,
  label,
  labels,
}: ChartTooltipProps & { labels: readonly string[] }) => {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="min-w-40 rounded-lg border border-border/50 bg-background p-2 text-xs shadow-xl">
      <p className="mb-1.5 font-medium text-foreground">{label == null ? "" : String(label)}</p>
      {payload.map((item) => {
        const dataKey = String(item.dataKey ?? "");
        const index = CATEGORIES.indexOf(dataKey as (typeof CATEGORIES)[number]);
        const name = index >= 0 ? labels[index] : dataKey;
        return (
          <div key={dataKey} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <span className="size-2 rounded-full" style={{ backgroundColor: item.color }} />
              {name}
            </span>
            <span className="font-mono font-medium tabular-nums text-foreground">
              {typeof item.value === "number" ? item.value.toLocaleString() : String(item.value ?? "")}
            </span>
          </div>
        );
      })}
    </div>
  );
};

const EndpointUsageBarChart: React.FC<EndpointUsageBarChartProps> = ({ endpointData }) => {
  const { t } = useTranslation();
  const categoryLabels = useMemo(
    () => [
      t("usageCommon.successful", { defaultValue: "Successful" }),
      t("usageCommon.failed", { defaultValue: "Failed" }),
    ],
    [t],
  );
  // Transform endpoint data into chart format
  const chartData = React.useMemo(() => {
    return Object.entries(endpointData || {}).map(([endpoint, data]) => ({
      endpoint,
      Successful: data.metrics.successful_requests,
      Failed: data.metrics.failed_requests,
    }));
  }, [endpointData]);

  const totals = React.useMemo(
    () =>
      chartData.reduce(
        (acc, row) => ({ Successful: acc.Successful + row.Successful, Failed: acc.Failed + row.Failed }),
        { Successful: 0, Failed: 0 },
      ),
    [chartData],
  );

  return (
    <Panel
      icon={ChartColumnStacked}
      title={t("usagePage.endpointUsageBarChart.title", { defaultValue: "Success vs Failed Requests by Endpoint" })}
      action={
        <div className="flex shrink-0 items-center gap-3 text-xs text-muted-foreground">
          {CATEGORIES.map((category, i) => (
            <span key={category} className="flex items-center gap-1.5">
              <span aria-hidden="true" className="size-2 rounded-[2px]" style={{ backgroundColor: COLORS[i] }} />
              <span>{categoryLabels[i]}</span>
              <span className="tabular-nums text-foreground">{totals[category].toLocaleString()}</span>
            </span>
          ))}
        </div>
      }
    >
      <BarChart
        className="h-64"
        data={chartData}
        index="endpoint"
        categories={CATEGORIES}
        categoryLabels={categoryLabels}
        colors={COLORS}
        valueFormatter={valueFormatter}
        customTooltip={(props) => <EndpointUsageTooltip {...props} labels={categoryLabels} />}
        showLegend={false}
        stack={true}
        maxBarSize={48}
        yAxisWidth={56}
      />
    </Panel>
  );
};

export default EndpointUsageBarChart;
