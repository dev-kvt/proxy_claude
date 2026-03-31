import type { AppConfig } from "../config/env.js";
import { resolveProviderModel } from "../config/modelMap.js";
import type { AnthropicContentBlock, AnthropicMessagesRequest } from "../schemas/anthropic.js";
import type { ProviderGenerateRequest, ProviderMessage } from "../schemas/provider.js";

function contentToText(content: string | AnthropicContentBlock[]): string {
  if (typeof content === "string") {
    return content;
  }

  return content
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("");
}

function systemToMessages(system: string | AnthropicContentBlock[] | undefined): ProviderMessage[] {
  if (system === undefined) {
    return [];
  }

  return [
    {
      role: "system",
      content: contentToText(system),
    },
  ];
}

export function anthropicToProvider(
  request: AnthropicMessagesRequest,
  config: Pick<AppConfig, "modelMap" | "defaultModel">,
): ProviderGenerateRequest {
  return {
    model: resolveProviderModel(request.model, config.modelMap, config.defaultModel),
    messages: [
      ...systemToMessages(request.system),
      ...request.messages.map(
        (message): ProviderMessage => ({
          role: message.role,
          content: contentToText(message.content),
        }),
      ),
    ],
    maxTokens: request.max_tokens,
    temperature: request.temperature,
    stop: request.stop_sequences,
  };
}
