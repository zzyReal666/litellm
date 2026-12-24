import i18n from "@/lib/i18n";

import type { DateRangePickerValue } from "@/components/shared/date_picker_types";
import type { EntityType, ExportFormat, ExportType } from "./types";

const fileDay = (date: Date | undefined): string =>
  date
    ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
    : i18n.t("entityUsageExport.fileNameAll", { defaultValue: "all" });

const entityLabel = (entityType: EntityType): string =>
  i18n.t(`entityUsageExport.entityTypes.${entityType}`, { defaultValue: entityType });

const exportTypeLabel = (exportType: ExportType): string =>
  i18n.t(`entityUsageExport.fileNameExportTypes.${exportType}`, { defaultValue: exportType });

export const exportFilename = (
  entityType: EntityType,
  exportType: ExportType,
  format: ExportFormat,
  dateRange: DateRangePickerValue,
): string => {
  const options = {
    defaultValue: "{{entity}}_usage_{{exportType}}_{{from}}_{{to}}.{{format}}",
    entity: entityLabel(entityType),
    exportType: exportTypeLabel(exportType),
    from: fileDay(dateRange.from),
    to: fileDay(dateRange.to),
    format,
  };
  return i18n.t("entityUsageExport.fileNameTemplate", options);
};

export const downloadBlob = (blob: Blob, filename: string): void => {
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.URL.revokeObjectURL(url);
};


export const localizeCsvHeaders = async (blob: Blob, format: ExportFormat): Promise<Blob> => {
  if (format !== "csv" || typeof blob.text !== "function") return blob;
  const text = await blob.text();
  const newlineIndex = text.search(/\r?\n/);
  if (newlineIndex < 0) return blob;
  const header = text.slice(0, newlineIndex).split(",");
  const localized = header.map((field) =>
    i18n.t(`entityUsageExport.csvHeaders.${field}`, { defaultValue: field }),
  );
  return new Blob([`${localized.join(",")}${text.slice(newlineIndex)}`], { type: blob.type });
};
