import type {
  AnthropicMessagesResponse,
  AnthropicStopReason,
} from "../schemas/anthropic.js";
import type { ProviderGenerateResponse } from "../schemas/provider.js";
import { createMessageId } from "../utils/ids.js";

export function mapFinishReason(finishReason: string | null): AnthropicStopReason | null {
  switch (finishReason) {
    case "stop":
    case "end_turn":
    case null:
      return "end_turn";
    case "length":
    case "max_tokens":
      return "max_tokens";
    case "tool_calls":
    case "tool_use":
      return "tool_use";
    case "stop_sequence":
      return "stop_sequence";
    default:
      return "end_turn";
  }
}

export function providerResponseToAnthropic(options: {
  requestedModel: string;
  providerResponse: ProviderGenerateResponse;
  inputTokens: number;
  outputTokens: number;
}): AnthropicMessagesResponse {
  const { requestedModel, providerResponse, inputTokens, outputTokens } = options;

  return {
    id: providerResponse.id || createMessageId(),
    type: "message",
    role: "assistant",
    model: requestedModel,
    content: [
      {
        type: "text",
        text: providerResponse.text,
      },
    ],
    stop_reason: mapFinishReason(providerResponse.finishReason),
    stop_sequence: null,
    usage: {
      input_tokens: inputTokens,
      output_tokens: outputTokens,
    },
  };
}
