import i18n from "@/lib/i18n";
import type { ProductLicenseInfo } from "@/lib/http/productLicense";

export interface LicenseRow {
  label: string;
  value: string;
}

export type LicenseTerm = "permanent" | "temporary" | "unknown";

const PERMANENT_TIME_TEXT = "长期有效";
const UNKNOWN_TIME_TEXT = "暂无信息";

export const formatLicenseValue = (value: string | number | null | undefined): string => {
  if (value === null || value === undefined || value === "") {
    return i18n.t("productLicense.notAvailable", { defaultValue: "N/A" });
  }
  return String(value);
};

// The proxy renders a permanent license's `time` as "长期有效" (t_start == t_end);
// a temporary one renders the start/end range instead.
export const licenseTermOf = (info: Pick<ProductLicenseInfo, "auth_state" | "time">): LicenseTerm => {
  if (info.auth_state !== "authorized" || info.time === UNKNOWN_TIME_TEXT || info.time === "") {
    return "unknown";
  }
  return info.time === PERMANENT_TIME_TEXT ? "permanent" : "temporary";
};

const licenseTermLabel = (term: LicenseTerm): string => {
  if (term === "permanent") {
    return i18n.t("productLicense.licenseTypePermanent", { defaultValue: "Permanent" });
  }
  if (term === "temporary") {
    return i18n.t("productLicense.licenseTypeTemporary", { defaultValue: "Temporary" });
  }
  return formatLicenseValue(null);
};

export const buildLicenseRows = (info: ProductLicenseInfo): LicenseRow[] => [
  {
    label: i18n.t("productLicense.machineCodeLabel", { defaultValue: "Machine code" }),
    value: formatLicenseValue(info.machine_code),
  },
  ...(info.device_serial
    ? [
        {
          label: i18n.t("productLicense.deviceSerialLabel", { defaultValue: "Device serial number" }),
          value: formatLicenseValue(info.device_serial),
        },
      ]
    : []),
  {
    label: i18n.t("productLicense.licenseTypeLabel", { defaultValue: "License type" }),
    value: licenseTermLabel(licenseTermOf(info)),
  },
  {
    label: i18n.t("productLicense.validUntilLabel", { defaultValue: "Valid until" }),
    value: formatLicenseValue(info.time),
  },
  {
    label: i18n.t("productLicense.grantedAtLabel", { defaultValue: "Granted at" }),
    value: formatLicenseValue(info.create_time),
  },
  {
    label: i18n.t("productLicense.versionLabel", { defaultValue: "License version" }),
    value: formatLicenseValue(info.license_version),
  },
  {
    label: i18n.t("productLicense.userCountLabel", { defaultValue: "Licensed users" }),
    value: formatLicenseValue(info.user_count),
  },
  {
    label: i18n.t("productLicense.threadCountLabel", { defaultValue: "Licensed threads" }),
    value: formatLicenseValue(info.thread_count),
  },
  {
    label: i18n.t("productLicense.userDescLabel", { defaultValue: "User description" }),
    value: formatLicenseValue(info.user_desc),
  },
];
