import { afterEach, beforeEach, describe, expect, it } from "vitest";

import i18n from "@/lib/i18n";
import { roleLabel } from "./roleLabels";

describe("roleLabel", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("en");
  });

  afterEach(async () => {
    await i18n.changeLanguage("en");
  });

  it("labels every user role the proxy can hand the dashboard", () => {
    expect(roleLabel("proxy_admin")).toBe("Proxy Admin");
    expect(roleLabel("proxy_admin_viewer")).toBe("Admin Viewer");
    expect(roleLabel("internal_user")).toBe("Internal User");
    expect(roleLabel("internal_user_viewer")).toBe("Internal Viewer");
    expect(roleLabel("org_admin")).toBe("Org Admin");
    expect(roleLabel("team")).toBe("Team");
    expect(roleLabel("customer")).toBe("Customer");
  });

  it("uses the localized label for a mapped role even when a server label is supplied", () => {
    expect(roleLabel("org_admin", "Administrator")).toBe("Org Admin");
    expect(roleLabel("proxy_admin", "Admin")).toBe("Proxy Admin");
  });

  it("falls back to the provided label for an unmapped role instead of leaking the raw value", () => {
    expect(roleLabel("unknown_role", "Custom Role")).toBe("Custom Role");
    expect(roleLabel("unknown_role")).toBe("unknown_role");
  });

  it("keeps the empty placeholder for a missing role", () => {
    expect(roleLabel(null)).toBe("-");
    expect(roleLabel(undefined, "Not Set")).toBe("Not Set");
  });

  it("renders the Chinese role names when the language is zh-CN", async () => {
    await i18n.changeLanguage("zh-CN");

    expect(roleLabel("proxy_admin")).toBe("代理管理员");
    expect(roleLabel("proxy_admin_viewer")).toBe("管理查看者");
    expect(roleLabel("internal_user")).toBe("内部用户");
    expect(roleLabel("internal_user_viewer")).toBe("内部查看者");
    expect(roleLabel("org_admin")).toBe("组织管理员");
    expect(roleLabel("team")).toBe("团队");
    expect(roleLabel("customer")).toBe("客户");
  });
});
