import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import LogsPage from "./page";
import { renderWithProviders, testQueryClient } from "../../../../tests/test-utils";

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
  default: function RequestLogsPanelMock() {
    return <div data-testid="request-logs-panel" />;
  },
}));

const fetchMock = vi.fn();

const jsonResponse = (body: unknown) => ({
  ok: true,
  status: 200,
  statusText: "OK",
  json: async () => body,
});

const requestedUrls = () => fetchMock.mock.calls.map(([url]) => String(url));

const emptyAuditLogs = { audit_logs: [], total: 0, page: 1, page_size: 50, total_pages: 0 };

const defaultProps = {
  accessToken: "sk-test",
  token: "jwt-test",
  userRole: "Admin",
  userID: "user-1",
  premiumUser: true,
};

const ORG_ADMIN_MEMBERSHIPS = [{ organization_id: "org-1", members: [{ user_id: "user-1", user_role: "org_admin" }] }];

const renderAs = (sessionRole: string, organizations: unknown[] = []) => {
  const session = { ...defaultProps, userId: defaultProps.userID, userRole: sessionRole };
  useAuthorizedMock.mockReturnValue(session);
  useOrganizationsMock.mockReturnValue({ data: organizations });
  return renderWithProviders(<LogsPage />);
};

describe("LogsPage network access by role", () => {
  beforeEach(() => {
    testQueryClient.clear();
    vi.clearAllMocks();
    useOrganizationsMock.mockReturnValue({ data: [] });
    fetchMock.mockImplementation(async (url: string) => {
      if (String(url).includes("/audit")) {
        return jsonResponse(emptyAuditLogs);
      }
      if (String(url).includes("/v2/team/list")) {
        return jsonResponse({ teams: [] });
      }
      return jsonResponse({ keys: [], total_count: 0 });
    });
    vi.stubGlobal("fetch", fetchMock);
  });

  const parkedRequests = () =>
    requestedUrls().filter((url) => /\/audit|status=deleted|\/key\/deleted/.test(url));

  it("keeps the parked log tabs unmounted and makes no admin requests for an internal user", async () => {
    renderAs("Internal User");

    expect(await screen.findByRole("tab", { name: "Request Logs" })).toBeInTheDocument();
    for (const hidden of ["Audit Logs", "Deleted Keys", "Deleted Teams"]) {
      expect(screen.queryByRole("tab", { name: hidden })).not.toBeInTheDocument();
    }
    expect(parkedRequests()).toEqual([]);
  });

  it("keeps the parked log tabs unmounted for an org admin", async () => {
    renderAs("Internal User", ORG_ADMIN_MEMBERSHIPS);

    expect(await screen.findByRole("tab", { name: "Request Logs" })).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Deleted Teams" })).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Deleted Keys" })).not.toBeInTheDocument();
    expect(parkedRequests()).toEqual([]);
  });

  it("keeps the parked log tabs unmounted and makes no admin requests for an admin", async () => {
    renderAs("Admin");

    expect(await screen.findByRole("tab", { name: "Request Logs" })).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Audit Logs" })).not.toBeInTheDocument();
    expect(parkedRequests()).toEqual([]);
  });
});
