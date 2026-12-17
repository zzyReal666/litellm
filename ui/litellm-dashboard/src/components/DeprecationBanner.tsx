"use client";

import React, { useState } from "react";
import { Info, X } from "lucide-react";
import i18n from "@/lib/i18n";

const DEPRECATION_TARGET_DATE = () => i18n.t("deprecationBanner.targetDate", { defaultValue: "September 1, 2026" });

interface DeprecationBannerProps {
  featureName: string;
}

export const DeprecationBanner: React.FC<DeprecationBannerProps> = ({ featureName }) => {
  const [isClosed, setIsClosed] = useState(false);

  if (isClosed) {
    return null;
  }

  return (
    <div
      role="alert"
      className="mb-4 flex items-start gap-3 rounded-lg border border-border bg-muted/50 px-4 py-3 text-sm"
    >
      <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1">
        <p className="font-medium">
          {i18n.t("deprecationBanner.title", {
            featureName,
            defaultValue: "{{featureName}} is on a draft deprecation list",
          })}
        </p>
        <p className="mt-1 break-words text-muted-foreground">
          {i18n.t("deprecationBanner.description", {
            featureName,
            date: DEPRECATION_TARGET_DATE(),
            defaultValue:
              "{{featureName}} is one of several experimental features we're considering removing, potentially as early as {{date}}. This list is a draft and is not final.",
          })}
        </p>
      </div>
      <button
        type="button"
        aria-label={i18n.t("common.close", { defaultValue: "Close" })}
        onClick={() => setIsClosed(true)}
        className="shrink-0 rounded-md p-0.5 text-muted-foreground transition-colors hover:text-foreground"
      >
        <X className="size-4" />
      </button>
    </div>
  );
};
