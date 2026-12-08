import i18n from "@/lib/i18n";
import { useProviderFields } from "@/app/(dashboard)/hooks/providers/useProviderFields";
import { useGuardrails } from "@/app/(dashboard)/hooks/guardrails/useGuardrails";
import { useTags } from "@/app/(dashboard)/hooks/tags/useTags";
import { all_admin_roles, isUserTeamAdminForAnyTeam } from "@/utils/roles";
import { modelCreationScope } from "@/utils/modelPermissions";
import { Switch } from "@/components/ui/switch";
import { Field, FieldLabel } from "@/components/ui/field";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SearchSelect, type SearchSelectOption } from "@/components/shared/SearchSelect";
import { credentialOptions } from "@/components/shared/credentialOptions";
import { SimpleTooltip } from "@/components/ui/tooltip";
import { Info, X } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/shared/Alert";
import { Button } from "@/components/ui/button";
import React, { useEffect, useMemo, useState } from "react";
import { FormProvider, useWatch, type UseFormReturn } from "react-hook-form";
import TeamDropdown from "../common_components/team_dropdown";
import { requiredRule } from "../common_components/formRules";
import { labelWithHint } from "@/components/shared/form/LabelWithHint";
import {
  MountedFormField,
  MountedFormProvider,
  type MountRegistry,
  type MountedFormValues,
} from "../common_components/MountedFormField";
import type { Team } from "../key_team_helpers/key_list";
import { type CredentialItem, type ProviderCreateInfo, credentialCreateCall, modelAvailableCall } from "../networking";
import CredentialModal from "../model_add/CredentialModal";
import { federatedProviderOf } from "../model_add/credential_federation";
import { buildCredential, type CredentialSubmission } from "../model_add/credential_form_helpers";
import { ProviderLogo } from "../molecules/models/ProviderLogo";
import AccessGroupTagsCombobox from "./AccessGroupTagsCombobox";
import { withRequirement } from "./FieldRequirements";
import AdvancedSettings from "./advanced_settings";
import ConditionalPublicModelName from "./conditional_public_model_name";
import LiteLLMModelNameField from "./litellm_model_name";
import ConnectionErrorDisplay from "./model_connection_test";
import ProviderSpecificFields from "./provider_specific_fields";
import { TEST_MODES } from "./add_model_modes";
import DecisionModelNote from "./DecisionModelNote";
import { type DecisionCatalog } from "@/lib/decisionModels";
import useAuthorized from "@/app/(dashboard)/hooks/useAuthorized";
import { credentialsKeys } from "@/app/(dashboard)/hooks/credentials/useCredentials";
import { extractProxyErrorMessage } from "@/lib/http/client";
import { toast } from "@/lib/toast";
import { isProxyAdminRole } from "@/utils/roles";
import { useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface AddModelFormProps {
  form: UseFormReturn<MountedFormValues>; // For the Add Model tab
  registry: MountRegistry;
  mountedValues: () => MountedFormValues;
  handleOk: () => Promise<boolean>;
  selectedProvider: string | null;
  setSelectedProvider: (provider: string | null) => void;
  providerModels: string[];
  getPlaceholder: (provider: string) => string;
  showAdvancedSettings: boolean;
  setShowAdvancedSettings: (show: boolean) => void;
  teams: Team[] | null;
  credentials: CredentialItem[];
  decisionCatalog: DecisionCatalog;
}

const connectionTestModelName = (values: MountedFormValues): string | undefined => {
  const named = values.model_name || values.model;
  if (Array.isArray(named)) {
    return named.join(", ");
  }
  return typeof named === "string" ? named : undefined;
};

const AddModelForm: React.FC<AddModelFormProps> = ({
  form,
  registry,
  mountedValues,
  handleOk,
  selectedProvider,
  setSelectedProvider,
  providerModels,
  getPlaceholder,
  showAdvancedSettings,
  setShowAdvancedSettings,
  teams,
  credentials,
  decisionCatalog,
}) => {
  const [testMode, setTestMode] = useState<string>("chat");
  const [isResultModalVisible, setIsResultModalVisible] = useState<boolean>(false);
  const [isTestingConnection, setIsTestingConnection] = useState<boolean>(false);
  // Using a unique ID to force the ConnectionErrorDisplay to remount and run a fresh test
  const [connectionTestId, setConnectionTestId] = useState<string>("");

  const { accessToken, userRole, premiumUser, userId, isViewOnly } = useAuthorized();
  const {
    data: providerMetadata,
    isLoading: isProviderMetadataLoading,
    error: providerMetadataError,
  } = useProviderFields();
  const { data: guardrailsData } = useGuardrails();
  const guardrailsList = guardrailsData?.guardrails.map((g) => g.guardrail_name);
  const { data: tagsList } = useTags();
  const selectedCredentialName = useWatch({ control: form.control, name: "litellm_credential_name" });
  const pickedProvider = useWatch({ control: form.control, name: "custom_llm_provider" });
  const queryClient = useQueryClient();
  const [isFederatedCredentialModalOpen, setIsFederatedCredentialModalOpen] = useState(false);
  const canCreateFederatedCredential =
    isProxyAdminRole(userRole ?? "") && federatedProviderOf(selectedProvider) !== null;

  const handleCreateFederatedCredential = async (submission: CredentialSubmission) => {
    const credential = buildCredential(submission, submission.credential_values);
    try {
      await credentialCreateCall(accessToken, credential);
    } catch (error) {
      toast.error(extractProxyErrorMessage(error));
      return;
    }
    toast.success(i18n.t("addModel.addModelForm.credentialAdded", { defaultValue: "Credential added successfully" }));
    setIsFederatedCredentialModalOpen(false);
    await queryClient.invalidateQueries({ queryKey: credentialsKeys.all });
    form.setValue("litellm_credential_name", credential.credential_name, { shouldDirty: true });
  };

  const handleTestConnection = async () => {
    setIsTestingConnection(true);
    setConnectionTestId(`test-${Date.now()}`);
    setIsResultModalVisible(true);
  };

  const [isTeamOnly, setIsTeamOnly] = useState<boolean>(false);
  const [modelAccessGroups, setModelAccessGroups] = useState<string[]>([]);
  // Team admin specific state
  const [teamAdminSelectedTeam, setTeamAdminSelectedTeam] = useState<string | null>(null);

  useEffect(() => {
    const fetchModelAccessGroups = async () => {
      const response = await modelAvailableCall(accessToken, "", "", false, null, true, true);
      setModelAccessGroups(response["data"].map((model: any) => model["id"]));
    };
    fetchModelAccessGroups();
  }, [accessToken]);

  const sortedProviderMetadata: ProviderCreateInfo[] = useMemo(() => {
    if (!providerMetadata) {
      return [];
    }
    return [...providerMetadata].sort((a, b) => a.provider_display_name.localeCompare(b.provider_display_name));
  }, [providerMetadata]);

  const providerOptions: SearchSelectOption[] = useMemo(
    () =>
      sortedProviderMetadata.map((providerInfo) => ({
        label: providerInfo.provider_display_name,
        value: providerInfo.provider,
        icon: <ProviderLogo provider={providerInfo.provider} className="w-5 h-5" />,
      })),
    [sortedProviderMetadata],
  );

  const pickedLitellmProvider = sortedProviderMetadata.find(
    (providerInfo) => providerInfo.provider === pickedProvider,
  )?.litellm_provider;

  const credentialSelectOptions: SearchSelectOption[] = useMemo(() => credentialOptions(credentials), [credentials]);

  const applyProviderSelection = (provider: string | null) => {
    setSelectedProvider(provider);
    form.setValue("model", []);
    form.setValue("model_name", undefined);
  };

  const providerMetadataErrorText = providerMetadataError
    ? providerMetadataError instanceof Error
      ? providerMetadataError.message
      : i18n.t("addModel.addModelForm.providerLoadFailed", { defaultValue: "Failed to load providers" })
    : null;

  const isAdmin = all_admin_roles.includes(userRole);
  const isTeamAdmin = isUserTeamAdminForAnyTeam(teams, userId);
  // Same owner the Auto-Routers tab uses, so the two creation forms cannot disagree about
  // who has to name a team. This form is only reachable when creation is allowed at all.
  const createScope = modelCreationScope(
    { userRole, userID: userId, isViewOnly },
    { teams, disabledForInternalUsers: false },
  );
  const requiresTeamScope = createScope === "team-required";

  return (
    <>
      <h2 className="mb-4 text-2xl font-semibold text-foreground">
        {i18n.t("addModel.addModelForm.addModelButton", { defaultValue: "Add Model" })}
      </h2>

      <Card>
        <CardContent>
          <FormProvider {...form}>
            <MountedFormProvider value={{ control: form.control, registry }}>
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  void handleOk().then((submitted) => {
                    if (submitted) {
                      setTeamAdminSelectedTeam(null);
                    }
                  });
                }}
              >
                <>
                  {requiresTeamScope && (
                    <>
                      <MountedFormField
                        label={withRequirement(
                          labelWithHint(
                            i18n.t("addModel.addModelForm.selectTeamByokLabel", { defaultValue: "Select Team" }),
                            i18n.t("addModel.addModelForm.selectTeamTooltip", {
                              defaultValue: "Select the team for which you want to add this model",
                            }),
                          ),
                          true,
                        )}
                        name="team_id"
                        required
                        rules={{
                          validate: {
                            required: requiredRule(
                              i18n.t("addModel.addModelForm.selectTeamRequired", {
                                defaultValue: "Please select a team to continue",
                              }),
                            ),
                          },
                        }}
                        className="mb-4"
                      >
                        {(control) => (
                          <TeamDropdown
                            value={control.value as string | undefined}
                            onChange={(value) => {
                              control.onChange(value);
                              setTeamAdminSelectedTeam(value);
                            }}
                          />
                        )}
                      </MountedFormField>
                      {!teamAdminSelectedTeam && (
                        <Alert variant="info" className="mb-4">
                          <Info />
                          <AlertTitle>
                            {i18n.t("addModel.addModelForm.teamSelectionRequiredTitle", {
                              defaultValue: "Team Selection Required",
                            })}
                          </AlertTitle>
                          <AlertDescription>
                            {i18n.t("addModel.addModelForm.teamSelectionRequiredDesc", {
                              defaultValue: "As a team admin, you need to select your team first before adding models.",
                            })}
                          </AlertDescription>
                        </Alert>
                      )}
                    </>
                  )}
                  {(isAdmin || (isTeamAdmin && teamAdminSelectedTeam)) && (
                    <>
                      <MountedFormField
                        label={withRequirement(
                          labelWithHint(
                            i18n.t("modelInfoView.provider", { defaultValue: "Provider" }),
                            i18n.t("addModel.addModelForm.providerTooltip", {
                              defaultValue: "E.g. OpenAI, Azure OpenAI, Anthropic, Bedrock, etc.",
                            }),
                          ),
                          true,
                        )}
                        name="custom_llm_provider"
                        required
                        rules={{
                          validate: {
                            required: requiredRule(
                              i18n.t("addModel.addModelForm.providerRequired", { defaultValue: "Required" }),
                            ),
                          },
                        }}
                        className="mb-4"
                      >
                        {(control) => (
                          <SearchSelect
                            inputId={control.id}
                            options={providerOptions}
                            emptyText={
                              providerMetadataErrorText ??
                              i18n.t("addModel.addModelForm.noProvidersFound", { defaultValue: "No providers found" })
                            }
                            placeholder={
                              isProviderMetadataLoading
                                ? i18n.t("addModel.addModelForm.providerLoadingPlaceholder", {
                                    defaultValue: "Loading providers...",
                                  })
                                : i18n.t("addModel.addModelForm.providerSelectPlaceholder", {
                                    defaultValue: "Select a provider",
                                  })
                            }
                            value={typeof control.value === "string" ? control.value : null}
                            onValueChange={(value) => {
                              control.onChange(value);
                              applyProviderSelection(value);
                            }}
                          />
                        )}
                      </MountedFormField>
                      <LiteLLMModelNameField
                        selectedProvider={selectedProvider}
                        providerModels={providerModels}
                        getPlaceholder={getPlaceholder}
                      />
                      <DecisionModelNote catalog={decisionCatalog} litellmProvider={pickedLitellmProvider} />

                      {/* Conditionally Render "Public Model Name" */}
                      <ConditionalPublicModelName />

                      {/* Select Mode */}
                      <MountedFormField
                        label={i18n.t("addModel.addModelForm.modeLabel", { defaultValue: "Mode" })}
                        name="mode"
                        className="mb-1"
                      >
                        {(control) => (
                          <div className="relative">
                            <Select
                              items={TEST_MODES}
                              value={(control.value as string | undefined) ?? null}
                              onValueChange={(value: string | null) => {
                                control.onChange(value);
                                setTestMode(value ?? "");
                              }}
                            >
                              <SelectTrigger
                                id={control.id}
                                className="w-full pr-14"
                                aria-label={i18n.t("addModel.addModelForm.modeLabel", { defaultValue: "Mode" })}
                              >
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {TEST_MODES.map((mode) => (
                                  <SelectItem key={mode.value} value={mode.value}>
                                    {mode.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            {control.value ? (
                              <button
                                type="button"
                                aria-label={i18n.t("addModel.addModelForm.clearMode", { defaultValue: "Clear mode" })}
                                data-testid="clear-model-mode"
                                className="absolute right-8 top-1/2 -translate-y-1/2 rounded-sm p-0.5 text-muted-foreground hover:text-foreground"
                                onClick={(event) => {
                                  event.preventDefault();
                                  control.onChange(null);
                                  setTestMode("");
                                }}
                              >
                                <X className="size-4" />
                              </button>
                            ) : null}
                          </div>
                        )}
                      </MountedFormField>
                      <div className="grid grid-cols-12">
                        <div className="col-span-5" />
                        <div className="col-span-5">
                          <p className="text-sm mb-5 mt-1">
                            <strong>
                              {i18n.t("defaultUserSettings.teamEntry.maxBudgetPlaceholder", {
                                defaultValue: "Optional",
                              })}
                            </strong>{" "}
                            {i18n.t("addModelForm.litellm-endpoint-to-use-when-health-checking", {
                              defaultValue: "- 中安云科 AI 安全网关 endpoint to use when health checking this model",
                            })}{" "}
                          </p>
                        </div>
                      </div>

                      {/* Credentials */}
                      <div className="mb-4">
                        <span className="text-sm text-muted-foreground">
                          {i18n.t("addModel.addModelForm.credentialsSectionDesc", {
                            defaultValue: "Either select existing credentials OR enter new provider credentials below",
                          })}
                        </span>
                      </div>

                      <MountedFormField
                        label={withRequirement(
                          i18n.t("addModel.addModelForm.existingCredentialsLabel", {
                            defaultValue: "Existing Credentials",
                          }),
                          false,
                        )}
                        name="litellm_credential_name"
                        defaultValue={null}
                        className="mb-4"
                      >
                        {(control) => (
                          <SearchSelect
                            inputId={control.id}
                            placeholder={i18n.t("addModel.addModelForm.existingCredentialsPlaceholder", {
                              defaultValue: "Select or search for existing credentials",
                            })}
                            options={credentialSelectOptions}
                            value={(control.value as string | null | undefined) ?? ""}
                            onClear={() => control.onChange(null)}
                            onValueChange={(value) => control.onChange(value === "" ? null : value)}
                          />
                        )}
                      </MountedFormField>

                      {/* Only show provider specific fields if no credentials selected */}
                      {!selectedCredentialName && (
                        <>
                          <div className="flex items-center my-4">
                            <div className="grow border-t border-border"></div>
                            <span className="px-4 text-muted-foreground text-sm">
                              {i18n.t("commonComponents.userSearchModal.orDivider", { defaultValue: "OR" })}
                            </span>
                            <div className="grow border-t border-border"></div>
                          </div>
                          <ProviderSpecificFields selectedProvider={selectedProvider} />
                          {canCreateFederatedCredential && (
                            <div className="mb-4 flex flex-col items-start gap-2">
                              <span className="text-sm text-muted-foreground">
                                {i18n.t("modelsEndpoints.AddModelForm.workloadIdentityFederationIsSavedAs", {
                                  defaultValue:
                                    "Workload identity federation is saved as a credential, then attached to this model.",
                                })}
                              </span>
                              <Button
                                type="button"
                                variant="outline"
                                onClick={() => setIsFederatedCredentialModalOpen(true)}
                              >
                                {i18n.t("modelsEndpoints.AddModelForm.useWorkloadIdentityFederation", {
                                  defaultValue: "Use workload identity federation",
                                })}
                              </Button>
                            </div>
                          )}
                        </>
                      )}
                      <div className="flex items-center my-4">
                        <div className="grow border-t border-border"></div>
                        <span className="px-4 text-muted-foreground text-sm">
                          {i18n.t("addModel.addModelForm.additionalModelInfoDivider", {
                            defaultValue: "Additional Model Info Settings",
                          })}
                        </span>
                        <div className="grow border-t border-border"></div>
                      </div>
                      {/* Team-only Model Switch - Only show for proxy admins, not team admins */}
                      {(isAdmin || !isTeamAdmin) && (
                        <Field className="mb-4">
                          <FieldLabel>
                            {labelWithHint(
                              i18n.t("addModel.addModelForm.teamByokLabel", { defaultValue: "Team-BYOK Model" }),
                              i18n.t("addModel.addModelForm.teamByokTooltip", {
                                defaultValue:
                                  "Only use this model + credential combination for this team. Useful when teams want to onboard their own OpenAI keys.",
                              }),
                            )}
                          </FieldLabel>
                          <SimpleTooltip
                            content={
                              !premiumUser
                                ? i18n.t("addModel.addModelForm.teamByokPremiumTooltip", {
                                    defaultValue:
                                      "This is an enterprise-only feature. Upgrade to premium to restrict model+credential combinations to a specific team.",
                                  })
                                : ""
                            }
                            side="top"
                          >
                            <span className="inline-flex">
                              <Switch
                                checked={isTeamOnly}
                                onCheckedChange={(checked) => {
                                  setIsTeamOnly(checked);
                                  if (!checked) {
                                    form.setValue("team_id", undefined);
                                  }
                                }}
                                disabled={!premiumUser}
                                aria-label={i18n.t("addModel.addModelForm.teamByokLabel", {
                                  defaultValue: "Team-BYOK Model",
                                })}
                              />
                            </span>
                          </SimpleTooltip>
                        </Field>
                      )}

                      {/* Conditional Team Selection */}
                      {isTeamOnly && !requiresTeamScope && (
                        <MountedFormField
                          label={labelWithHint(
                            i18n.t("addModel.addModelForm.selectTeamByokLabel", { defaultValue: "Select Team" }),
                            i18n.t("addModel.addModelForm.selectTeamByokTooltip", {
                              defaultValue: "Only keys for this team will be able to call this model.",
                            }),
                          )}
                          name="team_id"
                          className="mb-4"
                          required={isTeamOnly && !isAdmin}
                          rules={
                            isTeamOnly && !isAdmin
                              ? {
                                  validate: {
                                    required: requiredRule(
                                      i18n.t("addModel.addModelForm.selectTeamByokRequired", {
                                        defaultValue: "Please select a team.",
                                      }),
                                    ),
                                  },
                                }
                              : undefined
                          }
                        >
                          {(control) => (
                            <TeamDropdown
                              value={control.value as string | undefined}
                              onChange={control.onChange}
                              disabled={!premiumUser}
                            />
                          )}
                        </MountedFormField>
                      )}
                      {isAdmin && (
                        <>
                          <MountedFormField
                            label={withRequirement(
                              labelWithHint(
                                i18n.t("addModel.addModelForm.modelAccessGroupLabel", {
                                  defaultValue: "Model Access Group",
                                }),
                                i18n.t("addModel.addModelForm.modelAccessGroupTooltip", {
                                  defaultValue:
                                    "Use model access groups to give users access to select models, and add new ones to the group over time.",
                                }),
                              ),
                              false,
                            )}
                            name="model_access_group"
                            className="mb-4"
                          >
                            {(control) => (
                              <AccessGroupTagsCombobox
                                id={control.id}
                                value={control.value as string[] | undefined}
                                onChange={control.onChange}
                                options={modelAccessGroups}
                                ariaInvalid={control["aria-invalid"] ? true : undefined}
                                ariaDescribedBy={control["aria-describedby"]}
                              />
                            )}
                          </MountedFormField>
                        </>
                      )}
                      <AdvancedSettings
                        showAdvancedSettings={showAdvancedSettings}
                        setShowAdvancedSettings={setShowAdvancedSettings}
                        teams={teams}
                        guardrailsList={guardrailsList || []}
                        tagsList={tagsList || {}}
                        accessToken={accessToken || ""}
                      />
                    </>
                  )}
                  <div className="flex justify-between items-center mb-4">
                    <SimpleTooltip
                      content={i18n.t("addModel.addModelForm.needHelpTooltip", {
                        defaultValue: "Get help on our github",
                      })}
                    ></SimpleTooltip>
                    <div className="space-x-2">
                      <Button
                        variant="outline"
                        data-testid="test-connect-btn"
                        onClick={handleTestConnection}
                        disabled={isTestingConnection}
                        aria-busy={isTestingConnection}
                      >
                        {i18n.t("addModel.addModelForm.testConnectButton", { defaultValue: "Test Connect" })}
                      </Button>
                      <Button data-testid="add-model-btn" type="submit">
                        {i18n.t("addModel.addModelForm.addModelButton", { defaultValue: "Add Model" })}
                      </Button>
                    </div>
                  </div>
                </>
              </form>
            </MountedFormProvider>
          </FormProvider>
        </CardContent>
      </Card>

      {isFederatedCredentialModalOpen && (
        <CredentialModal
          open
          mode="add"
          initialProvider={selectedProvider}
          initialAuthMethod="federation"
          providerLocked
          onCancel={() => setIsFederatedCredentialModalOpen(false)}
          onSubmit={handleCreateFederatedCredential}
        />
      )}
      {/* Test Connection Results Modal */}
      <Dialog
        open={isResultModalVisible}
        onOpenChange={(open) => {
          if (!open) {
            setIsResultModalVisible(false);
            setIsTestingConnection(false);
          }
        }}
      >
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-[700px]">
          <DialogHeader>
            <DialogTitle>
              {i18n.t("addModel.addModelForm.connectionTestResultsTitle", { defaultValue: "Connection Test Results" })}
            </DialogTitle>
          </DialogHeader>
          {/* Only render the ConnectionErrorDisplay when modal is visible and we have a test ID */}
          {isResultModalVisible && (
            <ConnectionErrorDisplay
              // The key prop tells React to create a fresh component instance when it changes
              key={connectionTestId}
              formValues={mountedValues()}
              accessToken={accessToken}
              testMode={testMode}
              modelName={connectionTestModelName(form.getValues())}
              onClose={() => {
                setIsResultModalVisible(false);
                setIsTestingConnection(false);
              }}
              onTestComplete={() => setIsTestingConnection(false)}
            />
          )}
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setIsResultModalVisible(false);
                setIsTestingConnection(false);
              }}
            >
              {i18n.t("common.close", { defaultValue: "Close" })}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default AddModelForm;
