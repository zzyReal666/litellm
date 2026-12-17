/**
 * Endpoint configuration for CompareUI.
 * Add new endpoints here to extend the comparison functionality.
 */

import i18n from "@/lib/i18n";
import { Agent } from "../../llm_calls/fetch_agents";

// Endpoint identifiers
export const EndpointId = {
  CHAT_COMPLETIONS: "/v1/chat/completions",
  A2A_AGENTS: "/a2a",
  // Future endpoints:
  // RESPONSES: "/v1/responses",
  // ANTHROPIC: "/v1/messages",
} as const;

export type EndpointIdType = (typeof EndpointId)[keyof typeof EndpointId];

// Selector type determines what the user picks (model, agent, etc.)
export type SelectorType = "model" | "agent";

export interface EndpointConfig {
  id: EndpointIdType;
  label: string;
  selectorType: SelectorType;
  selectorLabel: () => string;
  selectorPlaceholder: () => string;
  inputPlaceholder: () => string;
  loadingMessage: () => string;
  validationMessage: () => string;
  loadingSelector: () => string;
  emptySelector: () => string;
}

// Endpoint configurations
export const ENDPOINT_CONFIGS: Record<EndpointIdType, EndpointConfig> = {
  [EndpointId.CHAT_COMPLETIONS]: {
    id: EndpointId.CHAT_COMPLETIONS,
    label: "/v1/chat/completions",
    selectorType: "model",
    selectorLabel: () => i18n.t("playground.compareModelSelector.modelLabel", { defaultValue: "Model" }),
    selectorPlaceholder: () => i18n.t("playground.compareModelSelector.selectModel", { defaultValue: "Select a model" }),
    inputPlaceholder: () => i18n.t("playground.compareModelSelector.inputPlaceholder", { defaultValue: "Send a prompt to compare models" }),
    loadingMessage: () => i18n.t("playground.compareModelSelector.loadingResponses", { defaultValue: "Gathering responses from all models..." }),
    validationMessage: () =>
      i18n.t("playground.compareModelSelector.selectModelBeforeSending", {
        defaultValue: "Select a model before sending a message.",
      }),
    loadingSelector: () => i18n.t("playground.compareModelSelector.loadingModels", { defaultValue: "Loading models..." }),
    emptySelector: () => i18n.t("playground.compareModelSelector.noModelsAvailable", { defaultValue: "No models available" }),
  },
  [EndpointId.A2A_AGENTS]: {
    id: EndpointId.A2A_AGENTS,
    label: "/a2a (Agents)",
    selectorType: "agent",
    selectorLabel: () => i18n.t("playground.compareModelSelector.agentLabel", { defaultValue: "Agent" }),
    selectorPlaceholder: () => i18n.t("playground.compareModelSelector.selectAgent", { defaultValue: "Select an agent" }),
    inputPlaceholder: () => i18n.t("playground.compareModelSelector.inputPlaceholderAgents", { defaultValue: "Send a message to compare agents" }),
    loadingMessage: () =>
      i18n.t("playground.compareModelSelector.loadingAgentResponses", { defaultValue: "Gathering responses from all agents..." }),
    validationMessage: () =>
      i18n.t("playground.compareModelSelector.selectAgentBeforeSending", {
        defaultValue: "Select an agent before sending a message.",
      }),
    loadingSelector: () => i18n.t("playground.compareModelSelector.loadingAgents", { defaultValue: "Loading agents..." }),
    emptySelector: () => i18n.t("playground.compareModelSelector.noAgentsAvailable", { defaultValue: "No agents available" }),
  },
};

// Get list of available endpoints for the dropdown
export const getAvailableEndpoints = () =>
  Object.values(ENDPOINT_CONFIGS).map((config) => ({
    value: config.id,
    label: config.label,
  }));

// Helper to get config for an endpoint
export const getEndpointConfig = (endpointId: EndpointIdType): EndpointConfig => ENDPOINT_CONFIGS[endpointId];

// Helper to check if endpoint uses agents
export const isAgentEndpoint = (endpointId: EndpointIdType): boolean =>
  ENDPOINT_CONFIGS[endpointId].selectorType === "agent";

// Helper to check if endpoint uses models
export const isModelEndpoint = (endpointId: EndpointIdType): boolean =>
  ENDPOINT_CONFIGS[endpointId].selectorType === "model";

// Selector options type - unified interface for both models and agents
export interface SelectorOption {
  value: string;
  label: string;
}

// Convert model options to unified format
export const modelOptionsToSelectorOptions = (models: string[]): SelectorOption[] =>
  models.map((model) => ({ value: model, label: model }));

// Convert agent options to unified format
export const agentOptionsToSelectorOptions = (agents: Agent[]): SelectorOption[] =>
  agents.map((agent) => ({
    value: agent.agent_name,
    label: agent.agent_name || agent.agent_id,
  }));

// Get the selected value field name based on endpoint
export const getSelectionFieldName = (endpointId: EndpointIdType): "model" | "agent" =>
  isAgentEndpoint(endpointId) ? "agent" : "model";

// Get the current selection from a comparison based on endpoint
export const getComparisonSelection = (
  comparison: { model: string; agent: string },
  endpointId: EndpointIdType,
): string => (isAgentEndpoint(endpointId) ? comparison.agent : comparison.model);

// Check if comparison has a valid selection for the endpoint
export const hasValidSelection = (
  comparison: { model: string; agent: string },
  endpointId: EndpointIdType,
): boolean => {
  const selection = getComparisonSelection(comparison, endpointId);
  return Boolean(selection && selection.trim());
};

/**
 * To add a new endpoint:
 *
 * 1. Add the endpoint ID to EndpointId const
 * 2. Add configuration to ENDPOINT_CONFIGS
 * 3. If the endpoint uses a new selector type (not model or agent):
 *    - Add the type to SelectorType
 *    - Add fetch logic in CompareUI.tsx
 *    - Add conversion function (e.g., xxxOptionsToSelectorOptions)
 * 4. Add request handling in CompareUI.tsx handleSendMessage
 *
 * Example for adding /v1/responses endpoint:
 *
 * EndpointId.RESPONSES = "/v1/responses"
 *
 * ENDPOINT_CONFIGS[EndpointId.RESPONSES] = {
 *   id: EndpointId.RESPONSES,
 *   label: "/v1/responses",
 *   selectorType: "model",
 *   selectorLabel: "Model",
 *   selectorPlaceholder: "Select a model",
 *   inputPlaceholder: "Send a prompt to compare responses",
 *   loadingMessage: "Gathering responses...",
 *   validationMessage: "Select a model before sending.",
 * }
 */
