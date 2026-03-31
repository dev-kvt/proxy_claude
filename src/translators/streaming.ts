import type { ServerResponse } from "node:http";

import type { AnthropicStopReason } from "../schemas/anthropic.js";
import type { ProviderStreamEvent } from "../schemas/provider.js";
import { estimateTextTokens } from "../services/tokenService.js";
import { mapFinishReason } from "./providerToAnthropic.js";
import { initSse, writeSseEvent, type SseFrame } from "../utils/sse.js";

export interface AnthropicStreamContext {
  messageId: string;
  requestedModel: string;
  inputTokens: number;
  providerEvents: AsyncIterable<ProviderStreamEvent>;
}

function createMessageStartFrame(context: AnthropicStreamContext): SseFrame {
  return {
    event: "message_start",
    data: {
      type: "message_start",
      message: {
        id: context.messageId,
        type: "message",
        role: "assistant",
        model: context.requestedModel,
        content: [],
        stop_reason: null,
        stop_sequence: null,
        usage: {
          input_tokens: context.inputTokens,
          output_tokens: 0,
        },
      },
    },
  };
}

function createContentStartFrame(): SseFrame {
  return {
    event: "content_block_start",
    data: {
      type: "content_block_start",
      index: 0,
      content_block: {
        type: "text",
        text: "",
      },
    },
  };
}

function createContentDeltaFrame(text: string): SseFrame {
  return {
    event: "content_block_delta",
    data: {
      type: "content_block_delta",
      index: 0,
      delta: {
        type: "text_delta",
        text,
      },
    },
  };
}

function createContentStopFrame(): SseFrame {
  return {
    event: "content_block_stop",
    data: {
      type: "content_block_stop",
      index: 0,
    },
  };
}

function createMessageDeltaFrame(stopReason: AnthropicStopReason | null, outputTokens: number): SseFrame {
  return {
    event: "message_delta",
    data: {
      type: "message_delta",
      delta: {
        stop_reason: stopReason,
        stop_sequence: null,
      },
      usage: {
        output_tokens: outputTokens,
      },
    },
  };
}

function createMessageStopFrame(): SseFrame {
  return {
    event: "message_stop",
    data: {
      type: "message_stop",
    },
  };
}

export async function* createAnthropicStreamFrames(
  context: AnthropicStreamContext,
): AsyncGenerator<SseFrame> {
  yield createMessageStartFrame(context);
  yield createContentStartFrame();

  let fullText = "";
  let outputTokens = 0;
  let stopReason: AnthropicStopReason | null = "end_turn";

  for await (const event of context.providerEvents) {
    if (event.type === "text_delta") {
      fullText += event.text;
      outputTokens = estimateTextTokens(fullText);

      if (event.text.length > 0) {
        yield createContentDeltaFrame(event.text);
      }

      continue;
    }

    outputTokens = event.usage.outputTokens ?? estimateTextTokens(fullText);
    stopReason = mapFinishReason(event.finishReason);
  }

  yield createContentStopFrame();
  yield createMessageDeltaFrame(stopReason, outputTokens);
  yield createMessageStopFrame();
}

export async function writeAnthropicStream(
  response: ServerResponse,
  context: AnthropicStreamContext,
): Promise<void> {
  initSse(response);

  for await (const frame of createAnthropicStreamFrames(context)) {
    writeSseEvent(response, frame);
  }

  response.end();
}
