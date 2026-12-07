import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import i18n from "@/lib/i18n";
import { ModelPricingSummary } from "./ModelPricingSummary";

describe("ModelPricingSummary in zh-CN", () => {
  afterEach(async () => {
    cleanup();
    await i18n.changeLanguage("en");
  });

  it("renders token and per-second prices in Chinese", async () => {
    await i18n.changeLanguage("zh-CN");

    render(
      <ModelPricingSummary
        model={{
          input_cost: "0.60",
          output_cost: "2.00",
          output_cost_per_second: 0.015,
          output_cost_per_second_tiers: [{ resolution: "1080p", cost: 0.12 }],
        }}
      />,
    );

    expect(screen.getByText("输入：¥0.60/1M tokens")).toBeInTheDocument();
    expect(screen.getByText("输出：¥2.00/1M tokens")).toBeInTheDocument();
    expect(screen.getByText("输出：¥0.015/s")).toBeInTheDocument();
    expect(screen.getByText("输出（1080p）：¥0.12/s")).toBeInTheDocument();
  });

  it("renders the pricing source notes in Chinese", async () => {
    await i18n.changeLanguage("zh-CN");

    render(
      <ModelPricingSummary
        model={{
          input_cost: "1.50",
          output_cost: "2.00",
          model_info: { pricing_overrides: ["input_cost_per_token"] },
        }}
      />,
    );

    expect(screen.getByText("自定义价格")).toBeInTheDocument();
    expect(screen.getByText("覆盖以下模型的价格表：input_cost_per_token")).toBeInTheDocument();
  });
});
