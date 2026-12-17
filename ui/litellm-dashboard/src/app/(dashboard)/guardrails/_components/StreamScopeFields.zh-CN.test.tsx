import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import i18n from "@/lib/i18n";
import { GuardrailStreamScopeCaption } from "./StreamScopeFields";

describe("GuardrailStreamScopeCaption", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("zh-CN");
  });

  afterEach(async () => {
    cleanup();
    await i18n.changeLanguage("en");
  });

  it("renders the request shape label with the mode and scope as its value", () => {
    render(<GuardrailStreamScopeCaption raw={{ pre_mcp_call: "both" }} modes={["pre_mcp_call"]} />);

    expect(screen.getByText("请求方式")).toBeInTheDocument();
    expect(screen.getByText("MCP 工具调用前: 流式与非流式")).toBeInTheDocument();
  });

  it("renders nothing when there is no mode to describe", () => {
    const { container } = render(<GuardrailStreamScopeCaption raw={undefined} modes={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
