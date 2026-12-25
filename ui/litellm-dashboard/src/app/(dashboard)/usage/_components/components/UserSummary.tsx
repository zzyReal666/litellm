import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import Papa from "papaparse";
import { z } from "zod";
import { format } from "date-fns";
import { userUsageSummaryCall } from "@/components/networking";
import type { DailyActivityRequest } from "@/components/UsagePage/dailyActivityApi";
import { downloadBlob } from "@/components/EntityUsageExport/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const schema = z.array(
  z.object({
    entity_alias: z.string(),
    entity_id: z.string(),
    user_email: z.string().nullable(),
    api_requests: z.number(),
    successful_requests: z.number(),
    failed_requests: z.number(),
    prompt_tokens: z.number(),
    completion_tokens: z.number(),
    spend: z.number(),
  }),
);

type Row = z.infer<typeof schema>[number];

function SummaryTable({ request }: { request: DailyActivityRequest }) {
  const { t } = useTranslation();
  const [rows, setRows] = useState<Row[] | "error" | null>(null);
  useEffect(() => {
    let active = true;
    userUsageSummaryCall(request)
      .then((data) => schema.parse(data))
      .then((data) => {
        if (active) setRows(data);
      })
      .catch(() => {
        if (active) setRows("error");
      });
    return () => {
      active = false;
    };
  }, [request]);
  if (rows === null) return <p>{t("userSummary.loading")}</p>;
  if (rows === "error") return <p role="alert">{t("userSummary.error")}</p>;
  const headers = ["name", "id", "email", "requests", "success", "failed", "rate", "tokens", "spend"].map((key) =>
    t(`userSummary.${key}`),
  );
  const metrics = (r: Row) => [
    r.api_requests,
    r.successful_requests,
    r.failed_requests,
    r.api_requests ? ((100 * r.successful_requests) / r.api_requests).toFixed(2) + "%" : t("userSummary.na"),
    r.prompt_tokens + r.completion_tokens,
    Number(r.spend.toFixed(10)),
  ];
  const total = rows.reduce<Row>(
    (a, b) => ({
      ...a,
      api_requests: a.api_requests + b.api_requests,
      successful_requests: a.successful_requests + b.successful_requests,
      failed_requests: a.failed_requests + b.failed_requests,
      prompt_tokens: a.prompt_tokens + b.prompt_tokens,
      completion_tokens: a.completion_tokens + b.completion_tokens,
      spend: a.spend + b.spend,
    }),
    {
      entity_alias: t("userSummary.total"),
      entity_id: "",
      user_email: null,
      api_requests: 0,
      successful_requests: 0,
      failed_requests: 0,
      prompt_tokens: 0,
      completion_tokens: 0,
      spend: 0,
    },
  );
  const values = [...rows, total].map((r) => [r.entity_alias, r.entity_id, r.user_email ?? "", ...metrics(r)]);
  const download = () => {
    const csv = Papa.unparse([headers, ...values], { escapeFormulae: true });
    downloadBlob(
      new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
      `${t("userSummary.title")}_${format(request.startTime, "yyyy-MM-dd")}_${format(request.endTime, "yyyy-MM-dd")}.csv`,
    );
  };
  return (
    <>
      <Button className="w-fit" size="sm" onClick={download}>
        {t("userSummary.export")}
      </Button>
      <div className="max-h-[60vh] overflow-auto">
        <table className="w-full text-sm whitespace-nowrap tabular-nums">
          <thead className="sticky top-0 bg-background">
            <tr>
              {headers.map((h) => (
                <th className="p-2 text-left" key={h}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {values.map((row, i) => (
              <tr key={i === rows.length ? "total" : "user-" + row[1]} className="border-t last:font-semibold">
                {row.map((v, j) => (
                  <td key={headers[j]} className="p-2">
                    {v}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export default function UserSummary({ request }: { request: DailyActivityRequest }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const range = format(request.startTime, "yyyy-MM-dd") + " ~ " + format(request.endTime, "yyyy-MM-dd");
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        {t("userSummary.title")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-[94vw]">
          <DialogHeader>
            <DialogTitle>
              {t("userSummary.title")} · {range}
            </DialogTitle>
          </DialogHeader>
          {open && <SummaryTable key={range} request={request} />}
        </DialogContent>
      </Dialog>
    </>
  );
}
