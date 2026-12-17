import i18n from "@/lib/i18n";
import { EndpointType } from "@/components/chat_ui/mode_endpoint_mapping";

export const OPEN_AI_VOICES = {
  ALLOY: "alloy",
  ASH: "ash",
  BALAD: "ballad",
  CORAL: "coral",
  ECHO: "echo",
  FABLE: "fable",
  NOVA: "nova",
  ONYX: "onyx",
  SAGE: "sage",
  SHIMMER: "shimmer",
} as const;

export type OpenAIVoice = (typeof OPEN_AI_VOICES)[keyof typeof OPEN_AI_VOICES];

export const getOpenAIVoiceLabels = () => ({
  ALLOY: i18n.t("playground.chatUi.voiceAlloy", { defaultValue: "Alloy - Professional and confident" }),
  ASH: i18n.t("playground.chatUi.voiceAsh", { defaultValue: "Ash - Casual and relaxed" }),
  BALAD: i18n.t("playground.chatUi.voiceBallad", { defaultValue: "Ballad - Smooth and melodic" }),
  CORAL: i18n.t("playground.chatUi.voiceCoral", { defaultValue: "Coral - Warm and engaging" }),
  ECHO: i18n.t("playground.chatUi.voiceEcho", { defaultValue: "Echo - Friendly and conversational" }),
  FABLE: i18n.t("playground.chatUi.voiceFable", { defaultValue: "Fable - Wise and measured" }),
  NOVA: i18n.t("playground.chatUi.voiceNova", { defaultValue: "Nova - Friendly and conversational" }),
  ONYX: i18n.t("playground.chatUi.voiceOnyx", { defaultValue: "Onyx - Deep and authoritative" }),
  SAGE: i18n.t("playground.chatUi.voiceSage", { defaultValue: "Sage - Wise and measured" }),
  SHIMMER: i18n.t("playground.chatUi.voiceShimmer", { defaultValue: "Shimmer - Bright and cheerful" }),
});

export const getOpenAIVoiceSelectOptions = () => {
  const labels = getOpenAIVoiceLabels();
  return Object.entries(OPEN_AI_VOICES).map(([key, voice]) => ({
    value: voice,
    label: labels[key as keyof typeof labels],
  }));
};

export const ENDPOINT_OPTIONS = [
  { value: EndpointType.CHAT, label: "/v1/chat/completions" },
  { value: EndpointType.RESPONSES, label: "/v1/responses" },
  { value: EndpointType.ANTHROPIC_MESSAGES, label: "/v1/messages" },
  { value: EndpointType.IMAGE, label: "/v1/images/generations" },
  { value: EndpointType.IMAGE_EDITS, label: "/v1/images/edits" },
  { value: EndpointType.EMBEDDINGS, label: "/v1/embeddings" },
  { value: EndpointType.SPEECH, label: "/v1/audio/speech" },
  { value: EndpointType.TRANSCRIPTION, label: "/v1/audio/transcriptions" },
  { value: EndpointType.A2A_AGENTS, label: "/v1/a2a/message/send" },
  { value: EndpointType.MCP, label: "/mcp-rest/tools/call" },
  { value: EndpointType.REALTIME, label: "/v1/realtime" },
  { value: EndpointType.INTERACTIONS, label: "/v1beta/interactions" },
];
