"use client";
import React, { useEffect, useState } from "react";
import i18n from "@/lib/i18n";
import { formatNumberWithCommas } from "@/utils/dataUtils";
import useAuthorized from "@/app/(dashboard)/hooks/useAuthorized";

// Define the props type
interface ViewUserSpendProps {
  userSpend: number | null;
  userMaxBudget: number | null;
  selectedTeam: any | null;
}
const ViewUserSpend: React.FC<ViewUserSpendProps> = ({ userSpend, userMaxBudget, selectedTeam }) => {
  const { userId: userID } = useAuthorized();
  let [spend, setSpend] = useState(userSpend !== null ? userSpend : 0.0);
  const [maxBudget, setMaxBudget] = useState(
    selectedTeam ? Number(formatNumberWithCommas(selectedTeam.max_budget, 4)) : null,
  );
  useEffect(() => {
    if (selectedTeam) {
      if (selectedTeam.team_alias === "Default Team") {
        setMaxBudget(userMaxBudget);
      } else {
        let setMaxBudgetFlag = false;
        if (selectedTeam.team_memberships) {
          /**
               * What 'team_memberships' looks like:
               * "team_memberships": [
               *  {
               *      "user_id": "2c315de3-e7ce-4269-b73e-b039a06187b1",
               *      "team_id": "test-team_515e6f42-ded2-4f0d-8919-0a1f43c5a45f",
               *      "budget_id": "0880769f-716a-4149-ab19-7f7651ad4db5",
               *      "litellm_budget_table": {
                  "soft_budget": null,
                  "max_budget": 20.0,
                  "max_parallel_requests": null,
                  "tpm_limit": null,
                  "rpm_limit": null,
                  "model_max_budget": null,
                  "budget_duration": null
              }
               */
          for (const member of selectedTeam.team_memberships) {
            if (
              member.user_id === userID &&
              "max_budget" in member.litellm_budget_table &&
              member.litellm_budget_table.max_budget !== null
            ) {
              setMaxBudget(member.litellm_budget_table.max_budget);
              setMaxBudgetFlag = true;
            }
          }
        }
        if (!setMaxBudgetFlag) {
          setMaxBudget(selectedTeam.max_budget);
        }
      }
    } else {
      setMaxBudget(userMaxBudget);
    }
  }, [selectedTeam, userMaxBudget]);
  useEffect(() => {
    if (userSpend !== null) {
      setSpend(userSpend);
    }
  }, [userSpend]);

  const displayMaxBudget = maxBudget !== null ? `¥${formatNumberWithCommas(Number(maxBudget), 4)} limit` : "No limit";

  const roundedSpend = spend !== undefined ? formatNumberWithCommas(spend, 4) : null;

  return (
    <div className="flex items-center">
      <div className="flex justify-between gap-x-6">
        <div>
          <p className="text-sm text-muted-foreground">
            {i18n.t("viewUserSpend.total-spend", { defaultValue: "Total Spend" })}
          </p>
          <p className="text-2xl font-semibold text-foreground">¥{roundedSpend}</p>
        </div>
        <div>
          <p className="text-sm text-muted-foreground">
            {i18n.t("viewUserSpend.max-budget", { defaultValue: "Max Budget" })}
          </p>
          <p className="text-2xl font-semibold text-foreground">{displayMaxBudget}</p>
        </div>
      </div>
    </div>
  );
};

export default ViewUserSpend;
