import i18n from "@/lib/i18n";

type RoleLabel = { key: string; label: string };

const ROLE_LABELS: Readonly<Record<string, RoleLabel>> = {
  proxy_admin: { key: "ssoModals.roleProxyAdmin", label: "Proxy Admin" },
  proxy_admin_viewer: { key: "ssoModals.roleAdminViewer", label: "Admin Viewer" },
  internal_user: { key: "ssoModals.roleInternalUser", label: "Internal User" },
  internal_user_viewer: { key: "ssoModals.roleInternalViewer", label: "Internal Viewer" },
  org_admin: { key: "roleLabels.orgAdmin", label: "Org Admin" },
  team: { key: "roleLabels.team", label: "Team" },
  customer: { key: "roleLabels.customer", label: "Customer" },
};

export const roleLabel = (role: string | null | undefined, fallback?: string): string => {
  if (!role) {
    return fallback ?? "-";
  }
  const entry = ROLE_LABELS[role];
  if (entry === undefined) {
    return fallback ?? role;
  }
  return i18n.t(entry.key, { defaultValue: fallback ?? entry.label });
};

const ROLE_DESCRIPTION_KEYS: Readonly<Record<string, string>> = {
  proxy_admin: "ssoModals.roleDescProxyAdmin",
  proxy_admin_viewer: "ssoModals.roleDescAdminViewer",
  internal_user: "ssoModals.roleDescInternalUser",
  internal_user_viewer: "ssoModals.roleDescInternalViewer",
};

export const roleDescription = (role: string | null | undefined, fallback?: string): string => {
  if (!role) {
    return fallback ?? "";
  }
  const key = ROLE_DESCRIPTION_KEYS[role];
  return key ? i18n.t(key, { defaultValue: fallback ?? "" }) : fallback ?? "";
};
