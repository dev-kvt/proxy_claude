import assert from "node:assert/strict";
import test from "node:test";

import { buildApp } from "../app.js";
import type { AppConfig } from "../config/env.js";
import type { Provider } from "../providers/base.js";
import type { ProviderGenerateRequest } from "../schemas/provider.js";

const config: AppConfig = {
  host: "127.0.0.1",
  port: 8080,
  logLevel: "error",
  provider: "openai",
  providerBaseUrl: "http://127.0.0.1:8000/v1",
  providerTimeoutMs: 10_000,
  modelMap: {},
};

const unusedProvider: Provider = {
  async generate(_request: ProviderGenerateRequest) {
    throw new Error("generate should not be called in count_tokens tests");
  },
  async *stream() {
    yield {
      type: "message_stop" as const,
      finishReason: "stop",
      usage: {},
    };
  },
};

test("POST /v1/messages/count_tokens returns a deterministic rough estimate", async () => {
  const app = buildApp({
    config,
    provider: unusedProvider,
  });

  try {
    const response = await app.inject({
      method: "POST",
      url: "/v1/messages/count_tokens",
      payload: {
        model: "claude-sonnet-test",
        system: "be brief",
        messages: [
          {
            role: "user",
            content: "hello there",
          },
        ],
      },
    });

    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.json(), {
      input_tokens: 14,
    });
  } finally {
    await app.close();
  }
});
