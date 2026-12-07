import { TriangleAlert } from "lucide-react";
import i18n from "@/lib/i18n";
import { useState } from "react";
import { z } from "zod";
import { modelPatchUpdateCall } from "./networking";
import { toast } from "@/lib/toast";
import { FieldGroup } from "@/components/ui/field";
import { FormField } from "@/components/shared/form/FormField";
import { Alert, AlertTitle } from "@/components/shared/Alert";
import { PasswordInput } from "@/components/shared/PasswordInput";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { UiLoadingSpinner } from "@/components/ui/ui-loading-spinner";
import { useZodForm } from "@/lib/forms/useZodForm";

const buildUpdateCredentialsSchema = () =>
  z.object({
    api_key: z
      .string()
      .min(1, i18n.t("updateModelCredentialsModal.enter-a-new-api-key", { defaultValue: "Enter a new API key" })),
  });

type UpdateCredentialsValues = z.infer<ReturnType<typeof buildUpdateCredentialsSchema>>;

const EMPTY_VALUES: UpdateCredentialsValues = { api_key: "" };

interface UpdateModelCredentialsModalProps {
  open: boolean;
  onCancel: () => void;
  accessToken: string;
  modelId: string;
  onUpdated: () => void;
}

export default function UpdateModelCredentialsModal({
  open,
  onCancel,
  accessToken,
  modelId,
  onUpdated,
}: UpdateModelCredentialsModalProps) {
  const form = useZodForm(buildUpdateCredentialsSchema(), { defaultValues: EMPTY_VALUES });
  const [isSaving, setIsSaving] = useState(false);

  const close = () => {
    form.reset(EMPTY_VALUES);
    onCancel();
  };

  const handleSubmit = async (values: UpdateCredentialsValues) => {
    const apiKey = values.api_key?.trim();
    if (!apiKey) {
      toast.fromError(
        i18n.t("updateModelCredentialsModal.enter-a-new-api-key", { defaultValue: "Enter a new API key" }),
      );
      return;
    }
    setIsSaving(true);
    try {
      await modelPatchUpdateCall(
        accessToken,
        { litellm_params: { api_key: apiKey }, model_info: { id: modelId } },
        modelId,
      );
      toast.success(i18n.t("updateModelCredentialsModal.api-key-updated", { defaultValue: "API key updated" }));
      form.reset(EMPTY_VALUES);
      onUpdated();
      onCancel();
    } catch (error) {
      console.error("Error updating API key:", error);
      toast.fromError(
        i18n.t("updateModelCredentialsModal.failed-to-update-api-key", { defaultValue: "Failed to update API key" }),
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !nextOpen && close()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle>
            {i18n.t("updateModelCredentialsModal.update-api-key", { defaultValue: "Update API Key" })}
          </DialogTitle>
        </DialogHeader>
        <span className="block mb-4 text-sm text-muted-foreground">
          {i18n.t("updateModelCredentialsModal.update-this-model-s-api-key-only-the-new-key", {
            defaultValue:
              "Update this model's API key. Only the new key is sent; the rest of the deployment configuration is left untouched.",
          })}{" "}
        </span>
        <Alert variant="warning" className="mb-4">
          <TriangleAlert />
          <AlertTitle>
            {i18n.t("updateModelCredentialsModal.onlyApiKeyRotated", {
              defaultValue:
                "Only the API key is rotated here. Models that authenticate with an Azure AD token, AWS credentials, or a Vertex service-account JSON aren't supported yet; update those from the model's 网关参数 for now.",
            })}
          </AlertTitle>
        </Alert>
        <form onSubmit={form.handleSubmit(handleSubmit)}>
          <FieldGroup>
            <FormField
              control={form.control}
              name="api_key"
              label={i18n.t("updateModelCredentialsModal.new-api-key", { defaultValue: "New API Key" })}
            >
              {({ ref, ...field }) => (
                <PasswordInput
                  {...field}
                  ref={ref}
                  placeholder={i18n.t("updateModelCredentialsModal.enter-the-new-api-key", {
                    defaultValue: "Enter the new API key",
                  })}
                  autoComplete="new-password"
                />
              )}
            </FormField>
          </FieldGroup>
          <div className="flex justify-end items-center mt-4 gap-2.5">
            <Button type="button" variant="outline" onClick={close}>
              {i18n.t("common.cancel", { defaultValue: "Cancel" })}
            </Button>
            <Button type="submit" disabled={isSaving}>
              {isSaving && <UiLoadingSpinner className="size-4" />}
              {i18n.t("updateModelCredentialsModal.update-api-key-2", { defaultValue: "Update API Key" })}{" "}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
