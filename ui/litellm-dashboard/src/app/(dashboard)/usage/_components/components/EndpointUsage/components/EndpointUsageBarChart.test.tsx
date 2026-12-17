import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderWithProviders } from "@/../tests/test-utils";
import { MetricWithMetadata } from "@/components/UsagePage/types";
import EndpointUsageBarChart, { EndpointUsageTooltip } from "./EndpointUsageBarChart";
import i18n from "@/lib/i18n";

const metric = (successful: number, failed: number): MetricWithMetadata => ({
  metrics: {
    spend: 0,
    prompt_tokens: 0,
    completion_tokens: 0,
    total_tokens: 0,
    api_requests: successful + failed,
    successful_requests: successful,
    failed_requests: failed,
    cache_read_input_tokens: 0,
    cache_creation_input_tokens: 0,
  },
  metadata: {},
  api_key_breakdown: {},
});

const endpointData = {
  "/chat/completions": metric(120, 5),
  "/embeddings": metric(40, 2),
};

describe("EndpointUsageBarChart", () => {
  it("renders the title and the header legend labels", () => {
    renderWithProviders(<EndpointUsageBarChart endpointData={endpointData} />);

    expect(screen.getByText("Success vs Failed Requests by Endpoint")).toBeInTheDocument();
    expect(screen.getByText("Successful")).toBeInTheDocument();
    expect(screen.getByText("Failed")).toBeInTheDocument();
    expect(screen.getByText("160")).toBeInTheDocument();
    expect(screen.getByText("7")).toBeInTheDocument();
  });

  it("renders stacked brand-blue and red bars per endpoint", () => {
    const { container } = renderWithProviders(<EndpointUsageBarChart endpointData={endpointData} />);

    expect(container.querySelectorAll(".recharts-bar")).toHaveLength(2);
    const rectangles = Array.from(container.querySelectorAll("path.recharts-rectangle"));
    expect(rectangles).toHaveLength(4);
    const fills = new Set(rectangles.map((rect) => rect.getAttribute("fill")));
    expect(fills).toEqual(new Set(["#2b3fd6", "#ef4444"]));

    const xPositions = rectangles.map((rect) => rect.getAttribute("d")?.split(",")[0]);
    expect(new Set(xPositions).size).toBe(2);
  });

  it("labels the x axis with endpoint names", () => {
    renderWithProviders(<EndpointUsageBarChart endpointData={endpointData} />);

    expect(screen.getAllByText("/chat/completions").length).toBeGreaterThan(0);
    expect(screen.getAllByText("/embeddings").length).toBeGreaterThan(0);
  });

  it("keeps the chart's own legend off; only the header legend is shown", () => {
    const { container } = renderWithProviders(<EndpointUsageBarChart endpointData={endpointData} />);

    expect(container.querySelector(".recharts-legend-wrapper")).toBeNull();
    expect(screen.queryByText("metrics.successful_requests")).not.toBeInTheDocument();
  });

  it("renders an empty chart without bars when endpointData is absent", () => {
    const { container } = renderWithProviders(<EndpointUsageBarChart />);

    expect(screen.getByText("Success vs Failed Requests by Endpoint")).toBeInTheDocument();
    expect(container.querySelectorAll("path.recharts-rectangle")).toHaveLength(0);
  });
});

describe("EndpointUsageTooltip", () => {
  it("shows the localized category labels and values", () => {
    const payload = [
      { dataKey: "Successful", value: 120, color: "#2b3fd6", payload: {} },
      { dataKey: "Failed", value: 5, color: "#ef4444", payload: {} },
    ] as unknown as React.ComponentProps<typeof EndpointUsageTooltip>["payload"];

    renderWithProviders(
      <EndpointUsageTooltip active label="/chat/completions" labels={["成功", "失败"]} payload={payload} />,
    );

    expect(screen.getByText("/chat/completions")).toBeInTheDocument();
    expect(screen.getByText("成功")).toBeInTheDocument();
    expect(screen.getByText("失败")).toBeInTheDocument();
    expect(screen.getByText("120")).toBeInTheDocument();
    expect(screen.getByText("5")).toBeInTheDocument();
    expect(screen.queryByText("Successful")).not.toBeInTheDocument();
  });

  it("renders the legend in Chinese when the UI language is zh-CN", async () => {
    await i18n.changeLanguage("zh-CN");
    try {
      renderWithProviders(<EndpointUsageBarChart endpointData={endpointData} />);

      expect(await screen.findByText("成功")).toBeInTheDocument();
      expect(screen.getByText("失败")).toBeInTheDocument();
      expect(screen.queryByText("Successful")).not.toBeInTheDocument();
    } finally {
      await i18n.changeLanguage("en");
    }
  });
});
