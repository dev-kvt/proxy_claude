import assert from "node:assert/strict";
import test from "node:test";

import type { AppConfig } from "../config/env.js";
import type { Provider } from "../providers/base.js";
import type { ProviderGenerateRequest } from "../schemas/provider.js";
import { buildApp } from "../app.js";

const config: AppConfig = {
  host: "127.0.0.1",
  port: 8080,
  logLevel: "error",
  provider: "openai",
  providerBaseUrl: "http://127.0.0.1:8000/v1",
  providerTimeoutMs: 10_000,
  modelMap: {
    "claude-sonnet-test": "local-model",
  },
};

class StubProvider implements Provider {
  receivedRequest?: ProviderGenerateRequest;

  async generate(request: ProviderGenerateRequest) {
    this.receivedRequest = request;

    return {
      id: "provider_msg_1",
      model: request.model,
      text: "Hello from the proxy",
      finishReason: "stop",
      usage: {
        inputTokens: 21,
        outputTokens: 5,
      },
    };
  }

  async *stream() {
    yield {
      type: "message_stop" as const,
      finishReason: "stop",
      usage: {},
    };
  }
}

test("POST /v1/messages returns an Anthropic-shaped response", async () => {
  const provider = new StubProvider();
  const app = buildApp({
    config,
    provider,
  });

  try {
    const response = await app.inject({
      method: "POST",
      url: "/v1/messages",
      payload: {
        model: "claude-sonnet-test",
        max_tokens: 256,
        messages: [
          {
            role: "user",
            content: "hello",
          },
        ],
      },
    });

    assert.equal(response.statusCode, 200);

    const payload = response.json();

    assert.equal(payload.type, "message");
    assert.equal(payload.role, "assistant");
    assert.equal(payload.model, "claude-sonnet-test");
    assert.equal(payload.content[0].type, "text");
    assert.equal(payload.content[0].text, "Hello from the proxy");
    assert.equal(payload.stop_reason, "end_turn");
    assert.equal(payload.usage.input_tokens, 21);
    assert.equal(payload.usage.output_tokens, 5);

    assert.equal(provider.receivedRequest?.model, "local-model");
    assert.equal(provider.receivedRequest?.messages[0]?.role, "user");
    assert.equal(provider.receivedRequest?.messages[0]?.content, "hello");
  } finally {
    await app.close();
  }
});
