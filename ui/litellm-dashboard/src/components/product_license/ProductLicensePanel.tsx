"use client";

import React, { useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Alert, AlertDescription, AlertTitle } from "@/components/shared/Alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useProductLicenseInfo } from "@/app/(dashboard)/hooks/productLicense/useProductLicenseInfo";
import { ProductLicenseInfo, downloadProductLicenseRequest, importProductLicense } from "@/lib/http/productLicense";
import { buildLicenseRows } from "@/components/product_license/productLicenseRows";
import { getProxyBaseUrl } from "@/components/networking";
import { consoleLoginUrl } from "@/components/product_license/consoleEntry";
import { toast } from "@/lib/toast";

interface ProductLicensePanelProps {
  standalone?: boolean;
}

interface LicenseDetailsCardProps {
  info: ProductLicenseInfo | null;
  loading: boolean;
}

const LicenseDetailsCard = ({ info, loading }: LicenseDetailsCardProps) => {
  const { t } = useTranslation();
  if (loading) {
    return <p className="text-sm text-muted-foreground">{t("common.loading", { defaultValue: "Loading..." })}</p>;
  }
  if (!info) {
    return (
      <p className="text-sm text-muted-foreground">
        {t("productLicense.noInfo", { defaultValue: "No license information available" })}
      </p>
    );
  }
  return (
    <dl className="grid gap-4 sm:grid-cols-2">
      {buildLicenseRows(info).map((row) => (
        <div key={row.label}>
          <dt className="text-xs text-muted-foreground">{row.label}</dt>
          <dd className="mt-1 break-all text-sm font-medium">{row.value}</dd>
        </div>
      ))}
    </dl>
  );
};

const LicenseStatusAlerts = ({ info, error }: { info: ProductLicenseInfo | null; error: string | null }) => {
  const { t } = useTranslation();
  if (error) {
    return (
      <Alert variant="error">
        <AlertTitle>{t("productLicense.fetchFailed", { defaultValue: "Unable to fetch license information" })}</AlertTitle>
        <AlertDescription>{error}</AlertDescription>
      </Alert>
    );
  }
  if (!info) {
    return null;
  }
  if (info.auth_state !== "authorized") {
    return (
      <Alert variant="warning">
        <AlertTitle>{t("productLicense.notAuthorized", { defaultValue: "This product is not licensed" })}</AlertTitle>
        <AlertDescription>{info.message}</AlertDescription>
      </Alert>
    );
  }
  if (!info.native_available) {
    return (
      <Alert variant="warning">
        <AlertTitle>
          {t("productLicense.nativeUnavailable", { defaultValue: "License component unavailable" })}
        </AlertTitle>
        <AlertDescription>
          {t("productLicense.nativeUnavailableHint", {
            defaultValue:
              "Make sure liblicense.so is installed on the server and its path is set via LITELLM_PRODUCT_LICENSE_LIB",
          })}
        </AlertDescription>
      </Alert>
    );
  }
  return null;
};

export default function ProductLicensePanel({ standalone = false }: ProductLicensePanelProps) {
  const { t } = useTranslation();
  const licenseQuery = useProductLicenseInfo();
  const [busy, setBusy] = useState<boolean>(false);
  const [importedInfo, setImportedInfo] = useState<ProductLicenseInfo | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const importMutation = useMutation({
    mutationFn: importProductLicense,
    onSuccess: (response) => {
      setImportedInfo(response.license);
      toast.success(response.message);
    },
    onError: (importError) => {
      toast.fromError(importError);
    },
  });

  const info = importedInfo ?? licenseQuery.data ?? null;
  const queryError = licenseQuery.error instanceof Error ? licenseQuery.error.message : null;
  const authorized = info?.auth_state === "authorized";

  const handleDownloadRequest = async () => {
    setBusy(true);
    try {
      const { blob, filename } = await downloadProductLicenseRequest();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);
      toast.success(
        t("productLicense.downloadRequestSuccess", { defaultValue: "License request code downloaded" }),
      );
    } catch (downloadError) {
      toast.fromError(downloadError);
    } finally {
      setBusy(false);
    }
  };

  const handleFileSelected = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }
    importMutation.mutate(file);
  };

  const pending = busy || importMutation.isPending;
  const consoleLoginHref = consoleLoginUrl(getProxyBaseUrl());

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {standalone
              ? t("productLicense.standaloneTitle", { defaultValue: "Software license activation" })
              : t("productLicense.pageTitle", { defaultValue: "Product license" })}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {info
              ? t("productLicense.productVersion", {
                  productName: info.product_name,
                  version: info.product_version,
                  defaultValue: "{{productName}} · version {{version}}",
                })
              : t("productLicense.subtitle", { defaultValue: "The product must be licensed before use" })}
          </p>
        </div>
        {info ? (
          <Badge variant={authorized ? "default" : "destructive"} data-testid="product-license-status">
            {info.status}
          </Badge>
        ) : null}
      </div>

      <LicenseStatusAlerts info={info} error={queryError} />

      <Card>
        <CardContent>
          <LicenseDetailsCard info={info} loading={licenseQuery.isLoading} />
        </CardContent>
      </Card>

      {info && !authorized ? (
        <Card>
          <CardHeader>
            <CardTitle>{t("productLicense.activationStepsTitle", { defaultValue: "License activation steps" })}</CardTitle>
          </CardHeader>
          <CardContent>
            <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
              <li>
                {t("productLicense.step1", {
                  defaultValue:
                    'Click "Download license request code" and submit the generated request file to the vendor.',
                })}
              </li>
              <li>
                {t("productLicense.step2", {
                  defaultValue:
                    'Once you receive the license file from the vendor, click "Upload license file" to import it.',
                })}
              </li>
              <li>
                {t("productLicense.step3", {
                  defaultValue:
                    "The license status refreshes automatically after a successful import, and the product is ready to use.",
                })}
              </li>
            </ol>
          </CardContent>
        </Card>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={handleDownloadRequest} disabled={pending}>
          {t("productLicense.downloadRequest", { defaultValue: "Download license request code" })}
        </Button>
        <Button onClick={() => fileInputRef.current?.click()} disabled={pending}>
          {pending
            ? t("productLicense.processing", { defaultValue: "Processing..." })
            : t("productLicense.uploadRequest", { defaultValue: "Upload license file" })}
        </Button>
        <Button
          variant="outline"
          onClick={() => {
            void licenseQuery.refetch();
          }}
          disabled={pending || licenseQuery.isFetching}
        >
          {t("productLicense.refreshStatus", { defaultValue: "Refresh status" })}
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".txt,.lic,.key,text/plain"
          className="hidden"
          onChange={handleFileSelected}
        />
      </div>

      {authorized && standalone ? (
        <p className="inline-flex flex-wrap items-baseline gap-1 text-sm text-muted-foreground">
          <span>{t("productLicense.activatedHint", { defaultValue: "The license is active," })}</span>
          <a className="underline" href={consoleLoginHref}>
            {t("productLicense.loginConsole", { defaultValue: "sign in to the management console" })}
          </a>
          <span>{t("productLicense.activatedHintSuffix", { defaultValue: "." })}</span>
        </p>
      ) : null}
    </div>
  );
}
