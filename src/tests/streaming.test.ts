import assert from "node:assert/strict";
import test from "node:test";

import { createAnthropicStreamFrames } from "../translators/streaming.js";

test("streaming translator emits Anthropic SSE frames in the expected order", async () => {
  async function* providerEvents() {
    yield {
      type: "text_delta" as const,
      text: "Hel",
    };
    yield {
      type: "text_delta" as const,
      text: "lo",
    };
    yield {
      type: "message_stop" as const,
      finishReason: "stop",
      usage: {
        outputTokens: 2,
      },
    };
  }

  const frames = [];

  for await (const frame of createAnthropicStreamFrames({
    messageId: "msg_test_123",
    requestedModel: "claude-sonnet-test",
    inputTokens: 11,
    providerEvents: providerEvents(),
  })) {
    frames.push(frame);
  }

  assert.deepEqual(
    frames.map((frame) => frame.event),
    [
      "message_start",
      "content_block_start",
      "content_block_delta",
      "content_block_delta",
      "content_block_stop",
      "message_delta",
      "message_stop",
    ],
  );

  assert.equal(
    (frames[0] as { data: { message: { usage: { input_tokens: number } } } }).data.message.usage
      .input_tokens,
    11,
  );
  assert.equal(
    (frames[2] as { data: { delta: { text: string } } }).data.delta.text,
    "Hel",
  );
  assert.equal(
    (frames[5] as { data: { delta: { stop_reason: string } } }).data.delta.stop_reason,
    "end_turn",
  );
  assert.equal(
    (frames[5] as { data: { usage: { output_tokens: number } } }).data.usage.output_tokens,
    2,
  );
});
