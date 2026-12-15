import React, { useState, useRef, useEffect } from "react";
import { CheckCircle2, ChevronRight, Code, PlayCircle, Save, XCircle } from "lucide-react";
import { createGuardrailCall, updateGuardrailCall, testCustomCodeGuardrail } from "@/components/networking";
import { toast } from "@/lib/toast";
import i18n from "@/lib/i18n";
import { loggingOnlyContinueFromParams, loggingOnlyScopeToChoice } from "../guardrail_info_helpers";
import { isGuardrailModeHidden } from "@/lib/hiddenProductEntries";
import type { LoggingOnlyScope, LoggingOnlyScopeChoice } from "../guardrail_info_helpers";
import {
  CustomCodeLoggingOnlyScopeSelect,
  getCustomCodeLoggingOnlyScopeCreate,
  getCustomCodeLoggingOnlyScopeUpdate,
} from "./CustomCodeLoggingOnlyScope";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxItem,
  ComboboxList,
  useComboboxAnchor,
} from "@/components/ui/combobox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { UiLoadingSpinner } from "@/components/ui/ui-loading-spinner";
import { StreamScopeFields } from "../StreamScopeFields";
import {
  formatGuardrailMode,
  streamScopeByModeFromConfig,
  streamScopeForUpdate,
  streamScopePayload,
  type GuardrailStreamScope,
} from "../guardrail_info_helpers";
import {
  CODE_TEMPLATES,
  MODE_OPTION_BY_VALUE,
  MODE_OPTIONS,
  PRIMITIVES,
  TEMPLATE_ITEMS,
  type ModeOption,
} from "./custom_code_catalog";
import { TEST_INPUT_EXAMPLES } from "./testInputExamples";

// Data for editing an existing guardrail

export interface EditGuardrailData {
  guardrail_id: string;
  guardrail_name: string;
  litellm_params: {
    mode?: string | string[] | Record<string, unknown>;
    default_on?: boolean;
    custom_code?: string;
    logging_only_scope?: LoggingOnlyScope | null;
    [key: string]: any;
  };
}

interface CustomCodeModalProps {
  visible: boolean;
  onClose: () => void;
  onSuccess: () => void;
  accessToken: string | null;
  /** If provided, the modal will be in edit mode */
  editData?: EditGuardrailData | null;
}

const CustomCodeModal: React.FC<CustomCodeModalProps> = ({ visible, onClose, onSuccess, accessToken, editData }) => {
  const anchor = useComboboxAnchor();
  const isEditMode = !!editData;
  const [guardrailName, setGuardrailName] = useState("");
  const [mode, setMode] = useState<string[]>(["pre_call"]);
  const [streamScopeByMode, setStreamScopeByMode] = useState<Record<string, GuardrailStreamScope>>({});
  const [loggingOnlyScopeChoice, setLoggingOnlyScopeChoice] = useState<LoggingOnlyScopeChoice>("default");
  const [loggingOnlyContinue, setLoggingOnlyContinue] = useState(false);
  const [defaultOn, setDefaultOn] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<string>("empty");
  const [code, setCode] = useState(CODE_TEMPLATES.empty.code);
  const [isSaving, setIsSaving] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [testExpanded, setTestExpanded] = useState(false);

  const [testInput, setTestInput] = useState(JSON.stringify(TEST_INPUT_EXAMPLES.pre_call.data, null, 2));
  const [testResult, setTestResult] = useState<any>(null);
  const [copiedPrimitive, setCopiedPrimitive] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Handle template change
  const handleTemplateChange = (templateKey: string) => {
    setSelectedTemplate(templateKey);

    // Check if it's a standard template
    setCode(CODE_TEMPLATES[templateKey as keyof typeof CODE_TEMPLATES].code);
  };

  // Normalize mode from API (string or string[]) to string[].
  // A tag-scoped mode dict ({ tags, default }) is managed outside this editor, so it
  // contributes no editable modes and is displayed read-only instead.
  const normalizeMode = (m: string | string[] | Record<string, unknown> | undefined): string[] => {
    if (m === undefined || m === null) return ["pre_call"];
    if (Array.isArray(m)) return m.length ? m : ["pre_call"];
    if (typeof m === "string") return [m];
    return [];
  };

  // Reset form when modal opens or editData changes
  useEffect(() => {
    if (visible) {
      if (editData) {
        // Edit mode: populate with existing data
        setGuardrailName(editData.guardrail_name || "");
        setMode(normalizeMode(editData.litellm_params?.mode));
        setStreamScopeByMode(
          streamScopeByModeFromConfig(
            editData.litellm_params?.stream_scope,
            normalizeMode(editData.litellm_params?.mode),
          ),
        );
        setLoggingOnlyScopeChoice(loggingOnlyScopeToChoice(editData.litellm_params?.logging_only_scope));
        setLoggingOnlyContinue(loggingOnlyContinueFromParams(editData.litellm_params));
        setDefaultOn(editData.litellm_params?.default_on || false);
        setCode(editData.litellm_params?.custom_code || CODE_TEMPLATES.empty.code);
        setSelectedTemplate(""); // No template selected in edit mode
      } else {
        // Create mode: reset to defaults
        setGuardrailName("");
        setMode(["pre_call"]);
        setStreamScopeByMode({});
        setLoggingOnlyScopeChoice("default");
        setLoggingOnlyContinue(false);
        setDefaultOn(true);
        setSelectedTemplate("empty");
        setCode(CODE_TEMPLATES.empty.code);
      }
      setTestResult(null);
      setTestExpanded(false);
    }
  }, [visible, editData]);

  // Copy primitive to clipboard
  const copyPrimitive = async (primitive: string) => {
    try {
      await navigator.clipboard.writeText(primitive);
      setCopiedPrimitive(primitive);
      setTimeout(() => setCopiedPrimitive(null), 2000);
    } catch (err) {
      console.error("Failed to copy:", err);
    }
  };

  // Handle tab key in textarea
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Tab") {
      e.preventDefault();
      const textarea = e.currentTarget;
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const newValue = code.substring(0, start) + "    " + code.substring(end);
      setCode(newValue);
      setTimeout(() => {
        textarea.selectionStart = textarea.selectionEnd = start + 4;
      }, 0);
    }
  };

  // Save guardrail (create or update)
  const handleSave = async () => {
    if (!guardrailName.trim()) {
      toast.fromError(
        i18n.t("guardrails.customCodeModal.noGuardrailName", { defaultValue: "Please enter a guardrail name" }),
      );
      return;
    }
    if (!code.trim()) {
      toast.fromError(i18n.t("guardrails.customCodeModal.noCustomCode", { defaultValue: "Please enter custom code" }));
      return;
    }
    if (!accessToken) {
      toast.fromError(
        i18n.t("guardrails.customCodeModal.noAccessToken", { defaultValue: "No access token available" }),
      );
      return;
    }

    setIsSaving(true);
    try {
      if (isEditMode && editData) {
        // Update existing guardrail
        const updateData: any = {
          litellm_params: {
            custom_code: code,
            ...getCustomCodeLoggingOnlyScopeUpdate(
              mode,
              editData.litellm_params,
              loggingOnlyScopeChoice,
              loggingOnlyContinue,
            ),
          },
        };

        // Only include changed fields
        if (guardrailName !== editData.guardrail_name) {
          updateData.guardrail_name = guardrailName;
        }
        const existingMode = normalizeMode(editData.litellm_params?.mode);
        const modeChanged = mode.length !== existingMode.length || mode.some((m, i) => m !== existingMode[i]);
        if (modeChanged) {
          updateData.litellm_params.mode = mode;
        }
        if (defaultOn !== editData.litellm_params?.default_on) {
          updateData.litellm_params.default_on = defaultOn;
        }
        const nextStreamScope = streamScopeForUpdate(
          mode,
          streamScopeByMode,
          editData.litellm_params?.stream_scope,
          existingMode,
        );
        if (nextStreamScope !== undefined) {
          updateData.litellm_params.stream_scope = nextStreamScope;
        }

        await updateGuardrailCall(accessToken, editData.guardrail_id, updateData);
        toast.success(
          i18n.t("guardrails.customCodeModal.updateSuccess", {
            defaultValue: "Custom code guardrail updated successfully",
          }),
        );
      } else {
        // Create new guardrail
        const streamScope = streamScopePayload(mode, streamScopeByMode);
        const guardrailData = {
          guardrail_name: guardrailName,
          litellm_params: {
            guardrail: "custom_code",
            mode: mode,
            default_on: defaultOn,
            custom_code: code,
            ...(streamScope !== undefined ? { stream_scope: streamScope } : {}),
            ...getCustomCodeLoggingOnlyScopeCreate(mode, loggingOnlyScopeChoice, loggingOnlyContinue),
          },
          guardrail_info: {},
        };

        await createGuardrailCall(accessToken, guardrailData);
        toast.success(
          i18n.t("guardrails.customCode.createSuccess", { defaultValue: "Custom code guardrail created successfully" }),
        );
      }
      onSuccess();
      onClose();
    } catch (error) {
      console.error("Failed to save guardrail:", error);
      const detail = error instanceof Error ? error.message : String(error);
      const duplicateName = /unique constraint|already exists|duplicate/i.test(detail);
      toast.fromError(
        duplicateName
          ? i18n.t("guardrails.customCodeModal.duplicateName", {
              defaultValue: "A guardrail with this name already exists. Choose a different name and try again.",
            })
          : i18n.t("guardrails.customCodeModal.saveFailed", {
              defaultValue: "Failed to {{action}} guardrail: {{error}}",
              action: isEditMode
                ? i18n.t("guardrails.customCodeModal.actionUpdate", { defaultValue: "update" })
                : i18n.t("guardrails.customCodeModal.actionCreate", { defaultValue: "create" }),
              error: detail,
            }),
      );
    } finally {
      setIsSaving(false);
    }
  };

  // Test guardrail using backend endpoint
  const handleTest = async () => {
    if (!accessToken) {
      setTestResult({
        error: i18n.t("guardrails.customCodeModal.noAccessToken", { defaultValue: "No access token available" }),
      });
      return;
    }

    setIsTesting(true);
    setTestResult(null);

    try {
      // Parse test input JSON
      let parsedInput;
      try {
        parsedInput = JSON.parse(testInput);
      } catch (e) {
        setTestResult({
          error: i18n.t("guardrails.customCodeModal.invalidTestJson", { defaultValue: "Invalid test input JSON" }),
        });
        setIsTesting(false);
        return;
      }

      // Ensure texts array exists
      if (!parsedInput.texts) {
        parsedInput.texts = [];
      }

      // Use first request-like or response-like mode for test input_type
      const requestModes = ["pre_call", "pre_mcp_call"];
      const responseModes = ["post_call", "post_mcp_call"].filter((mode) => !isGuardrailModeHidden(mode));
      const testInputType: "request" | "response" = mode.some((m) => requestModes.includes(m))
        ? "request"
        : mode.some((m) => responseModes.includes(m))
          ? "response"
          : "request";

      const response = await testCustomCodeGuardrail(accessToken, {
        custom_code: code,
        test_input: parsedInput,
        input_type: testInputType,
        request_data: {
          model: "test-model",
          metadata: {},
        },
      });

      if (response.success && response.result) {
        setTestResult(response.result);
      } else if (response.error) {
        setTestResult({
          error: response.error,
          error_type: response.error_type,
        });
      } else {
        setTestResult({
          error: i18n.t("guardrails.customCodeModal.unknownError", { defaultValue: "Unknown error occurred" }),
        });
      }
    } catch (error) {
      console.error("Failed to test custom code:", error);
      setTestResult({
        error:
          error instanceof Error
            ? error.message
            : i18n.t("guardrails.customCodeModal.testFailed", { defaultValue: "Failed to test custom code" }),
      });
    } finally {
      setIsTesting(false);
    }
  };

  const lineCount = code.split("\n").length;
  const selectedModeOptions = mode.map((value) => MODE_OPTION_BY_VALUE[value]).filter(Boolean);
  const rawEditMode = editData?.litellm_params?.mode;
  const tagScopedModeLabel =
    rawEditMode !== null && typeof rawEditMode === "object" && !Array.isArray(rawEditMode)
      ? formatGuardrailMode(rawEditMode) || "-"
      : null;

  return (
    <Dialog open={visible} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-[1400px]">
        <DialogHeader>
          <DialogTitle className="text-xl font-semibold">
            {isEditMode
              ? i18n.t("guardrails.customCodeModal.editTitle", { defaultValue: "Edit Custom Guardrail" })
              : i18n.t("guardrails.customCodeModal.createTitle", { defaultValue: "Create Custom Guardrail" })}
          </DialogTitle>
          <DialogDescription>
            {i18n.t("guardrails.customCodeModal.subtitle", {
              defaultValue: "Define custom logic using Python-like syntax",
            })}
          </DialogDescription>
        </DialogHeader>

        {/* Top Controls */}
        <div className="flex flex-wrap items-center gap-4 border-b border-border py-4">
          <div className="min-w-[160px] max-w-[200px] flex-1">
            <label className="mb-1 block text-xs font-medium text-muted-foreground">
              {i18n.t("guardrails.customCodeModal.guardrailNameLabel", { defaultValue: "Guardrail Name" })}
            </label>
            <Input
              value={guardrailName}
              onChange={(e) => setGuardrailName(e.target.value)}
              placeholder={i18n.t("guardrails.customCodeModal.guardrailNamePlaceholder", {
                defaultValue: "e.g., block-pii-custom",
              })}
            />
          </div>
          <div className="w-[280px]">
            <label className="mb-1 block text-xs font-medium text-muted-foreground">
              {tagScopedModeLabel
                ? i18n.t("guardrails.customCodeModal.modeTagScopedLabel", {
                    defaultValue: "Mode (tag-scoped, read-only)",
                  })
                : i18n.t("guardrails.customCodeModal.modeLabel", { defaultValue: "Mode (can select multiple)" })}
            </label>
            {tagScopedModeLabel ? (
              <Input
                value={tagScopedModeLabel}
                disabled
                aria-label={i18n.t("guardrails.customCodeModal.modeTagScopedAria", {
                  defaultValue: "Mode (tag-scoped)",
                })}
              />
            ) : (
              <Combobox
                items={MODE_OPTIONS}
                value={selectedModeOptions}
                onValueChange={(options: ModeOption[]) => setMode(options.map((option) => option.value))}
                multiple
              >
                <ComboboxChips render={<div ref={anchor} />} className="w-full">
                  {selectedModeOptions.map((option) => (
                    <ComboboxChip key={option.value} aria-label={option.label}>
                      {option.label}
                    </ComboboxChip>
                  ))}
                  <ComboboxChipsInput
                    placeholder={
                      mode.length === 0
                        ? i18n.t("guardrails.customCodeModal.modePlaceholder", { defaultValue: "Select modes" })
                        : undefined
                    }
                  />
                </ComboboxChips>
                <ComboboxContent anchor={anchor}>
                  <ComboboxEmpty>
                    {i18n.t("guardrails.customCodeModal.noMatchingModes", { defaultValue: "No matching modes" })}
                  </ComboboxEmpty>
                  <ComboboxList>
                    {(option: ModeOption) => (
                      <ComboboxItem key={option.value} value={option}>
                        {option.label}
                      </ComboboxItem>
                    )}
                  </ComboboxList>
                </ComboboxContent>
              </Combobox>
            )}
          </div>
          {mode.includes("logging_only") && (
            <CustomCodeLoggingOnlyScopeSelect value={loggingOnlyScopeChoice} onChange={setLoggingOnlyScopeChoice} />
          )}
          {mode.includes("logging_only") && (
            <div className="flex shrink-0 items-center gap-2 pt-5">
              <span className="text-sm text-muted-foreground">
                {i18n.t("guardrails.customCodeModal.loggingOnlyContinueLabel", {
                  defaultValue: "Continue observing the response after a flagged request",
                })}
              </span>
              <Switch
                checked={loggingOnlyScopeChoice === "default" && loggingOnlyContinue}
                disabled={loggingOnlyScopeChoice !== "default"}
                onCheckedChange={setLoggingOnlyContinue}
                aria-label={i18n.t("guardrails.customCodeModal.loggingOnlyContinueLabel", {
                  defaultValue: "Continue observing the response after a flagged request",
                })}
              />
            </div>
          )}
          <div className="w-[180px]">
            <label className="mb-1 block text-xs font-medium text-muted-foreground">
              {i18n.t("guardrails.customCodeModal.templateLabel", { defaultValue: "Template" })}
            </label>
            <Select
              items={TEMPLATE_ITEMS}
              value={selectedTemplate}
              onValueChange={(value: string | null) => value && handleTemplateChange(value)}
            >
              <SelectTrigger
                className="w-full"
                aria-label={i18n.t("guardrails.customCodeModal.templateLabel", { defaultValue: "Template" })}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectLabel>
                    {i18n.t("guardrails.customCodeModal.templateGroupStandard", { defaultValue: "STANDARD" })}
                  </SelectLabel>
                  {TEMPLATE_ITEMS.map((template) => (
                    <SelectItem key={template.value} value={template.value}>
                      {template.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-2 pt-5">
            <span className="text-sm text-muted-foreground">
              {i18n.t("guardrails.customCodeModal.defaultOnLabel", { defaultValue: "Default On" })}
            </span>
            <Switch
              checked={defaultOn}
              onCheckedChange={setDefaultOn}
              aria-label={i18n.t("guardrails.customCodeModal.defaultOnLabel", { defaultValue: "Default On" })}
            />
          </div>
        </div>
        {mode.length > 0 && (
          <div className="border-b border-border py-4">
            <StreamScopeFields modes={mode} value={streamScopeByMode} onChange={setStreamScopeByMode} />
          </div>
        )}

        {/* Main Content */}
        <div className="mt-4 flex gap-6">
          {/* Code Editor */}
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="mb-2 flex shrink-0 items-center justify-between">
              <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                {i18n.t("guardrails.customCodeModal.pythonLogicLabel", { defaultValue: "Python Logic" })}
              </span>
              <span className="text-xs text-muted-foreground">
                {i18n.t("guardrails.customCodeModal.restrictedEnv", {
                  defaultValue: "Restricted environment (no imports)",
                })}
              </span>
            </div>
            <div
              className="relative rounded-lg overflow-hidden border border-gray-700 bg-[#1e1e1e] shrink-0"
              style={{ minHeight: "300px", maxHeight: "400px" }}
            >
              {/* Line numbers */}
              <div
                className="absolute left-0 top-0 bottom-0 w-12 bg-[#1e1e1e] border-r border-gray-700 text-right pr-3 pt-3 select-none overflow-hidden"
                style={{
                  fontFamily: "'Fira Code', 'Monaco', 'Consolas', monospace",
                  fontSize: "14px",
                  lineHeight: "1.6",
                }}
              >
                {Array.from({ length: Math.max(lineCount, 20) }, (_, i) => (
                  <div key={i + 1} className="text-muted-foreground h-[22.4px]">
                    {i + 1}
                  </div>
                ))}
              </div>
              {/* Code textarea */}
              <textarea
                ref={textareaRef}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                onKeyDown={handleKeyDown}
                spellCheck={false}
                className="w-full h-full pl-14 pr-4 pt-3 pb-3 resize-none focus:outline-hidden bg-transparent text-gray-200"
                style={{
                  fontFamily: "'Fira Code', 'Monaco', 'Consolas', monospace",
                  fontSize: "14px",
                  lineHeight: "1.6",
                  tabSize: 4,
                }}
              />
            </div>

            {/* Test Section */}
            <Collapsible
              open={testExpanded}
              onOpenChange={setTestExpanded}
              className="mt-3 shrink-0 rounded-lg border border-border"
            >
              <CollapsibleTrigger className="flex w-full items-center gap-2 p-3 text-sm font-medium">
                <ChevronRight className={`size-4 transition-transform ${testExpanded ? "rotate-90" : ""}`} />
                <PlayCircle className="size-4 text-muted-foreground" />
                {i18n.t("guardrails.customCodeModal.testPanelHeader", { defaultValue: "Test Your Guardrail" })}
              </CollapsibleTrigger>
              <CollapsibleContent className="p-3 pt-0">
                <div className="space-y-3">
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="block text-xs font-medium text-muted-foreground">
                        {i18n.t("guardrails.customCodeModal.testInputLabel", { defaultValue: "Test Input (JSON)" })}
                      </label>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground">
                          {i18n.t("guardrails.customCodeModal.loadExampleLabel", { defaultValue: "Load example:" })}
                        </span>
                        <button
                          type="button"
                          onClick={() => setTestInput(JSON.stringify(TEST_INPUT_EXAMPLES.pre_call.data, null, 2))}
                          className="px-2 py-1 text-xs rounded-sm border border-warning/20 bg-warning/10 text-warning hover:bg-warning/15 transition-colors"
                        >
                          {i18n.t("guardrails.customCodeModal.examplePreCall", { defaultValue: "Pre-call" })}
                        </button>
                        <button
                          type="button"
                          onClick={() => setTestInput(JSON.stringify(TEST_INPUT_EXAMPLES.pre_mcp_call.data, null, 2))}
                          className="px-2 py-1 text-xs rounded-sm border border-purple-200 bg-purple-50 text-purple-700 hover:bg-purple-100 transition-colors dark:border-purple-800 dark:bg-purple-950 dark:text-purple-300 dark:hover:bg-purple-900"
                        >
                          {i18n.t("guardrails.customCodeModal.examplePreMcp", { defaultValue: "Pre MCP" })}
                        </button>
                        <button
                          type="button"
                          onClick={() => setTestInput(JSON.stringify(TEST_INPUT_EXAMPLES.post_call.data, null, 2))}
                          className="px-2 py-1 text-xs rounded-sm border border-success/20 bg-success/10 text-success hover:bg-success/15 transition-colors"
                        >
                          {i18n.t("guardrails.customCodeModal.examplePostCall", { defaultValue: "Post-call" })}
                        </button>
                      </div>
                    </div>
                    <div className="mb-2 rounded-sm border border-border bg-muted/40 p-2 text-xs text-muted-foreground">
                      <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                        <div>
                          <strong>texts</strong>:{" "}
                          {i18n.t("guardrails.customCodeModal.fieldTextsDesc", {
                            defaultValue: "Message content (always)",
                          })}
                        </div>
                        <div>
                          <strong>images</strong>:{" "}
                          {i18n.t("guardrails.customCodeModal.fieldImagesDesc", {
                            defaultValue: "Base64 images (vision)",
                          })}
                        </div>
                        <div>
                          <strong>tools</strong>:{" "}
                          {i18n.t("guardrails.customCodeModal.fieldToolsDesc", { defaultValue: "Tool definitions" })}{" "}
                          <span className="text-warning">(pre_call)</span>,{" "}
                          {i18n.t("guardrails.customCodeModal.fieldToolsMcpDesc", {
                            defaultValue: "MCP as OpenAI tool",
                          })}{" "}
                          <span className="text-purple-600">(pre_mcp_call)</span>
                        </div>
                        <div>
                          <strong>tool_calls</strong>:{" "}
                          {i18n.t("guardrails.customCodeModal.fieldToolCallsDesc", { defaultValue: "LLM tool calls" })}{" "}
                          <span className="text-success">(post_call)</span>
                        </div>
                        <div>
                          <strong>structured_messages</strong>:{" "}
                          {i18n.t("guardrails.customCodeModal.fieldStructuredMessagesDesc", {
                            defaultValue: "Full messages",
                          })}{" "}
                          <span className="text-warning">(pre_call)</span>
                        </div>
                        <div>
                          <strong>model</strong>:{" "}
                          {i18n.t("guardrails.customCodeModal.fieldModelDesc", { defaultValue: "Model name (always)" })}
                        </div>
                      </div>
                    </div>
                    <Textarea
                      value={testInput}
                      onChange={(e) => setTestInput(e.target.value)}
                      rows={8}
                      className="font-mono text-xs field-sizing-fixed"
                      placeholder={i18n.t("guardrails.customCodeModal.testInputPlaceholder", {
                        defaultValue: '{"texts": ["test message"], ...}',
                      })}
                    />
                  </div>
                  <div className="flex items-center gap-3">
                    <Button size="sm" onClick={handleTest} disabled={isTesting} aria-busy={isTesting}>
                      {isTesting ? <UiLoadingSpinner className="size-4" /> : <PlayCircle />}
                      {isTesting
                        ? i18n.t("guardrails.customCodeModal.runningButton", { defaultValue: "Running..." })
                        : i18n.t("guardrails.customCodeModal.runTestButton", { defaultValue: "Run Test" })}
                    </Button>
                    {testResult && (
                      <div
                        className={`flex items-center gap-2 text-sm ${
                          testResult.error
                            ? "text-destructive"
                            : testResult.action === "allow"
                              ? "text-success"
                              : testResult.action === "block"
                                ? "text-warning"
                                : "text-info"
                        }`}
                      >
                        {testResult.error ? (
                          <>
                            <XCircle className="size-4" />
                            <span>
                              {testResult.error_type && <span className="font-medium">[{testResult.error_type}] </span>}
                              {testResult.error}
                            </span>
                          </>
                        ) : testResult.action === "allow" ? (
                          <>
                            <CheckCircle2 className="size-4" />{" "}
                            {i18n.t("guardrails.customCodeModal.testResultAllowed", { defaultValue: "Allowed" })}
                          </>
                        ) : testResult.action === "block" ? (
                          <>
                            <XCircle className="size-4" />{" "}
                            {i18n.t("guardrails.customCodeModal.testResultBlocked", {
                              reason: testResult.reason,
                              defaultValue: `Blocked: ${testResult.reason}`,
                            })}
                          </>
                        ) : testResult.action === "modify" ? (
                          <>
                            <CheckCircle2 className="size-4" />{" "}
                            {i18n.t("guardrails.customCodeModal.testResultModified", { defaultValue: "Modified" })}
                            {testResult.texts && testResult.texts.length > 0 && (
                              <span className="ml-1 text-xs text-muted-foreground">
                                -&gt; {testResult.texts[0].substring(0, 50)}
                                {testResult.texts[0].length > 50 ? "..." : ""}
                              </span>
                            )}
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="size-4" />{" "}
                            {testResult.action || i18n.t("common.unknown", { defaultValue: "Unknown" })}
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </CollapsibleContent>
            </Collapsible>
            {/* Contribution CTA Banner */}
          </div>

          {/* Primitives Panel */}
          <div className="w-[300px] shrink-0 overflow-auto border-l border-border pl-6">
            <div className="mb-3 flex items-center gap-2">
              <Code className="size-4 text-muted-foreground" />
              <span className="font-semibold">
                {i18n.t("guardrails.customCodeModal.availablePrimitivesTitle", {
                  defaultValue: "Available Primitives",
                })}
              </span>
            </div>
            <p className="mb-3 text-xs text-muted-foreground">
              {i18n.t("guardrails.customCodeModal.availablePrimitivesDesc", {
                defaultValue: "Click to copy functions to clipboard",
              })}
            </p>

            <div className="space-y-2">
              {Object.entries(PRIMITIVES).map(([category, primitives]) => (
                <Collapsible
                  key={category}
                  defaultOpen={category === "Return Values"}
                  className="rounded-lg border border-border"
                >
                  <CollapsibleTrigger className="group flex w-full items-center justify-between px-3 py-2 text-sm font-medium">
                    {category}
                    <ChevronRight className="size-4 transition-transform group-data-panel-open:rotate-90" />
                  </CollapsibleTrigger>
                  <CollapsibleContent className="px-3 pb-3">
                    <div className="space-y-2">
                      {primitives.map((p) => (
                        <button
                          key={p.name}
                          onClick={() => copyPrimitive(p.name)}
                          className={`w-full rounded-sm px-2 py-2 text-left transition-colors ${
                            copiedPrimitive === p.name ? "bg-accent" : "bg-muted/40 hover:bg-accent"
                          }`}
                        >
                          {copiedPrimitive === p.name ? (
                            <span className="flex items-center gap-1 font-mono text-xs">
                              <CheckCircle2 className="size-3.5" />{" "}
                              {i18n.t("guardrails.customCodeModal.copied", { defaultValue: "Copied!" })}
                            </span>
                          ) : (
                            <>
                              <div className="font-mono text-xs">{p.name}</div>
                              <div className="mt-0.5 text-[10px] text-muted-foreground">{p.desc}</div>
                            </>
                          )}
                        </button>
                      ))}
                    </div>
                  </CollapsibleContent>
                </Collapsible>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="mt-4 flex items-center justify-between border-t border-border pt-4">
          <span className="text-xs text-muted-foreground">
            {i18n.t("guardrails.customCodeModal.autoSaveNotice", {
              defaultValue: "Changes are auto-saved to local draft",
            })}
          </span>
          <div className="flex items-center gap-3">
            <Button variant="secondary" onClick={onClose}>
              {i18n.t("common.cancel", { defaultValue: "Cancel" })}
            </Button>
            <Button onClick={handleSave} disabled={isSaving || !guardrailName.trim()} aria-busy={isSaving}>
              {isSaving ? <UiLoadingSpinner className="size-4" /> : <Save />}
              {isEditMode
                ? i18n.t("guardrails.customCodeModal.updateButton", { defaultValue: "Update Guardrail" })
                : i18n.t("guardrails.customCodeModal.saveButton", { defaultValue: "Save Guardrail" })}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default CustomCodeModal;
