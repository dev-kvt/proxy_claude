import type {
  AnthropicContentBlock,
  AnthropicCountTokensRequest,
  AnthropicMessagesRequest,
} from "../schemas/anthropic.js";
import { ProxyError } from "../utils/errors.js";

type TextOnlyRequest = Pick<AnthropicMessagesRequest, "messages" | "system" | "tools">;
type TextOnlyCountRequest = Pick<AnthropicCountTokensRequest, "messages" | "system" | "tools">;

function assertTextBlocks(blocks: AnthropicContentBlock[], field: string): void {
  for (const [index, block] of blocks.entries()) {
    if (block.type !== "text") {
      throw new ProxyError(
        400,
        "invalid_request_error",
        `${field}[${index}].type="${block.type}" is not supported yet. This MVP proxy only supports text content.`,
      );
    }
  }
}

export function assertTextOnlyRequest(request: TextOnlyRequest | TextOnlyCountRequest): void {
  if (request.tools?.length) {
    throw new ProxyError(
      400,
      "invalid_request_error",
      'Tools are not supported yet. Run Claude Code with `--tools ""` for the MVP proxy.',
    );
  }

  if (Array.isArray(request.system)) {
    assertTextBlocks(request.system, "system");
  }

  for (const [messageIndex, message] of request.messages.entries()) {
    if (Array.isArray(message.content)) {
      assertTextBlocks(message.content, `messages[${messageIndex}].content`);
    }
  }
}
