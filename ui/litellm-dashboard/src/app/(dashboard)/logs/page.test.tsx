import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import LogsPage from "./page";
import { renderWithProviders } from "../../../../tests/test-utils";

const { useAuthorizedMock, useOrganizationsMock } = vi.hoisted(() => ({
  useAuthorizedMock: vi.fn(),
  useOrganizationsMock: vi.fn(),
}));

vi.mock("@/app/(dashboard)/hooks/useAuthorized", () => ({
  default: useAuthorizedMock,
}));

vi.mock("@/app/(dashboard)/hooks/organizations/useOrganizations", () => ({
  useOrganizations: useOrganizationsMock,
}));

vi.mock("@/components/logs/request/RequestLogsPanel", () => ({
  default: function RequestLogsPanelMock({ isActive }: { isActive: boolean }) {
    return <div data-testid="request-logs-panel">{isActive ? "active" : "inactive"}</div>;
  },
}));

vi.mock("@/components/logs/audit/AuditLogsPanel", () => ({
  default: function AuditLogsPanelMock({ isActive }: { isActive: boolean }) {
    return <div data-testid="audit-logs-panel">{isActive ? "active" : "inactive"}</div>;
  },
}));

vi.mock("@/components/DeletedKeysPage/DeletedKeysPage", () => ({
  default: function DeletedKeysPageMock() {
    return <div data-testid="deleted-keys-page" />;
  },
}));

vi.mock("@/components/DeletedTeamsPage/DeletedTeamsPage", () => ({
  default: function DeletedTeamsPageMock() {
    return <div data-testid="deleted-teams-page" />;
  },
}));

const defaultProps = {
  accessToken: "test-token",
  token: "test-token",
  userRole: "Admin",
  userID: "user-1",
  premiumUser: false,
};

const ORG_ADMIN_MEMBERSHIPS = [{ organization_id: "org-1", members: [{ user_id: "user-1", user_role: "org_admin" }] }];

const renderAs = (sessionRole: string, organizations: unknown[] = []) => {
  useAuthorizedMock.mockReturnValue({ ...defaultProps, userId: defaultProps.userID, userRole: sessionRole });
  useOrganizationsMock.mockReturnValue({ data: organizations });
  return renderWithProviders(<LogsPage />);
};

const tabNames = () => screen.getAllByRole("tab").map((tab) => tab.textContent);

describe("LogsPage", () => {
  beforeEach(() => {
    useAuthorizedMock.mockReturnValue({ ...defaultProps, userId: defaultProps.userID });
    useOrganizationsMock.mockReturnValue({ data: [] });
  });

  it("shows only the request logs tab while the other log tabs are parked", () => {
    renderAs("Admin");

    expect(tabNames()).toEqual(["Request Logs"]);
    for (const hidden of ["Audit Logs", "Deleted Keys", "Deleted Teams"]) {
      expect(screen.queryByRole("tab", { name: hidden })).not.toBeInTheDocument();
    }
    expect(screen.getByRole("tab", { name: "Request Logs" })).toHaveAttribute("aria-selected", "true");
  });

  it("mounts only the request logs panel so parked panels do not query", () => {
    renderAs("Admin");

    expect(screen.getByTestId("request-logs-panel")).toHaveTextContent("active");
    expect(screen.queryByTestId("audit-logs-panel")).not.toBeInTheDocument();
    expect(screen.queryByTestId("deleted-keys-page")).not.toBeInTheDocument();
    expect(screen.queryByTestId("deleted-teams-page")).not.toBeInTheDocument();
  });

  describe("admin-only tabs", () => {
    it.each(["Internal User", "Internal Viewer"])("keeps every admin tab hidden from %s", (role) => {
      renderAs(role);

      expect(tabNames()).toEqual(["Request Logs"]);
      expect(screen.queryByRole("tab", { name: "Audit Logs" })).not.toBeInTheDocument();
      expect(screen.queryByRole("tab", { name: "Deleted Keys" })).not.toBeInTheDocument();
      expect(screen.queryByRole("tab", { name: "Deleted Teams" })).not.toBeInTheDocument();
    });

    it("never mounts the panels that call the admin-only endpoints for an internal user", () => {
      renderAs("Internal User");

      expect(screen.queryByTestId("audit-logs-panel")).not.toBeInTheDocument();
      expect(screen.queryByTestId("deleted-teams-page")).not.toBeInTheDocument();
      expect(screen.queryByTestId("deleted-keys-page")).not.toBeInTheDocument();
      expect(screen.getByTestId("request-logs-panel")).toBeInTheDocument();
    });
  });

  describe("organization admins", () => {
    it("keeps the parked deleted tabs and the refused audit tab hidden from an org admin", () => {
      renderAs("Internal User", ORG_ADMIN_MEMBERSHIPS);

      expect(tabNames()).toEqual(["Request Logs"]);
      expect(screen.queryByTestId("deleted-keys-page")).not.toBeInTheDocument();
      expect(screen.queryByTestId("deleted-teams-page")).not.toBeInTheDocument();
      expect(screen.queryByTestId("audit-logs-panel")).not.toBeInTheDocument();
    });

    it("keeps an internal user in the same org without an org_admin membership at one tab", () => {
      renderAs("Internal User", [
        { organization_id: "org-1", members: [{ user_id: "user-1", user_role: "internal_user" }] },
      ]);

      expect(tabNames()).toEqual(["Request Logs"]);
    });
  });

  describe("auth-not-ready guard", () => {
    it("shows a loading spinner when credentials are not yet resolved", () => {
      useAuthorizedMock.mockReturnValue({ ...defaultProps, userId: defaultProps.userID, accessToken: null });
      renderWithProviders(<LogsPage />);

      expect(screen.getByRole("status", { name: "Loading" })).toHaveAttribute("aria-busy", "true");
      expect(screen.queryByRole("tab", { name: "Request Logs" })).not.toBeInTheDocument();
    });

    it("renders the tabs (no spinner) once all credentials are present", () => {
      renderAs("Admin");

      expect(screen.queryByRole("status", { name: "Loading" })).not.toBeInTheDocument();
      expect(screen.getByRole("tab", { name: "Request Logs" })).toBeInTheDocument();
    });
  });
});
