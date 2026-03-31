import type {
  AnthropicContentBlock,
  AnthropicCountTokensRequest,
  AnthropicMessagesRequest,
} from "../schemas/anthropic.js";

export function estimateTextTokens(text: string): number {
  if (text.trim().length === 0) {
    return 0;
  }

  return Math.ceil(text.length / 4);
}

function contentToText(content: string | AnthropicContentBlock[]): string {
  if (typeof content === "string") {
    return content;
  }

  return content
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("");
}

export class TokenService {
  estimateTextTokens(text: string): number {
    return estimateTextTokens(text);
  }

  countInputTokens(
    request: Pick<AnthropicMessagesRequest, "messages" | "system"> | Pick<AnthropicCountTokensRequest, "messages" | "system">,
  ): number {
    let total = 0;

    if (request.system !== undefined) {
      total += 4;
      total += estimateTextTokens(contentToText(request.system));
    }

    for (const message of request.messages) {
      total += 4;
      total += estimateTextTokens(message.role);
      total += estimateTextTokens(contentToText(message.content));
    }

    return total;
  }
}
