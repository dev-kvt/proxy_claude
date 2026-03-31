import type { Logger } from "../utils/logger.js";
import { ProxyError } from "../utils/errors.js";
import type { Provider } from "./base.js";
import type {
  ProviderGenerateRequest,
  ProviderGenerateResponse,
  ProviderStreamEvent,
  ProviderUsage,
} from "../schemas/provider.js";
import { createMessageId } from "../utils/ids.js";

interface OpenAICompatibleProviderOptions {
  apiKey?: string;
  baseUrl: string;
  timeoutMs: number;
  logger: Logger;
}

function extractText(value: unknown): string {
  if (typeof value === "string") {
    return value;
  }

  if (!Array.isArray(value)) {
    return "";
  }

  return value
    .map((item) => {
      if (!item || typeof item !== "object") {
        return "";
      }

      const typedItem = item as Record<string, unknown>;

      if (typedItem.type === "text" && typeof typedItem.text === "string") {
        return typedItem.text;
      }

      if (typedItem.type === "output_text" && typeof typedItem.text === "string") {
        return typedItem.text;
      }

      return "";
    })
    .join("");
}

function extractDeltaText(value: unknown): string {
  if (typeof value === "string") {
    return value;
  }

  if (!Array.isArray(value)) {
    return "";
  }

  return value
    .map((item) => {
      if (!item || typeof item !== "object") {
        return "";
      }

      const typedItem = item as Record<string, unknown>;

      if (typedItem.type === "text" && typeof typedItem.text === "string") {
        return typedItem.text;
      }

      return "";
    })
    .join("");
}

function usageFromOpenAI(value: unknown): ProviderUsage {
  if (!value || typeof value !== "object") {
    return {};
  }

  const usage = value as Record<string, unknown>;

  return {
    inputTokens: typeof usage.prompt_tokens === "number" ? usage.prompt_tokens : undefined,
    outputTokens:
      typeof usage.completion_tokens === "number" ? usage.completion_tokens : undefined,
  };
}

async function readProviderError(response: Response): Promise<ProxyError> {
  const text = await response.text();
  const message = text || `Provider request failed with status ${response.status}.`;

  if (response.status === 400) {
    return new ProxyError(400, "invalid_request_error", message);
  }

  if (response.status === 401) {
    return new ProxyError(401, "authentication_error", message);
  }

  if (response.status === 403) {
    return new ProxyError(403, "permission_error", message);
  }

  if (response.status === 404) {
    return new ProxyError(404, "not_found_error", message);
  }

  if (response.status === 429) {
    return new ProxyError(429, "rate_limit_error", message);
  }

  if (response.status >= 500) {
    return new ProxyError(502, "api_error", message);
  }

  return new ProxyError(500, "api_error", message);
}

async function* iterateSseData(stream: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();

    if (done) {
      buffer += decoder.decode();
      buffer = buffer.replaceAll("\r\n", "\n");
      break;
    }

    buffer += decoder.decode(value, { stream: true });
    buffer = buffer.replaceAll("\r\n", "\n");

    let separatorIndex = buffer.indexOf("\n\n");

    while (separatorIndex !== -1) {
      const rawEvent = buffer.slice(0, separatorIndex);
      buffer = buffer.slice(separatorIndex + 2);

      const data = rawEvent
        .split("\n")
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5).trimStart())
        .join("\n")
        .trim();

      if (data.length > 0) {
        yield data;
      }

      separatorIndex = buffer.indexOf("\n\n");
    }
  }
}

export class OpenAICompatibleProvider implements Provider {
  private readonly apiKey?: string;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly logger: Logger;

  constructor(options: OpenAICompatibleProviderOptions) {
    this.apiKey = options.apiKey;
    this.baseUrl = options.baseUrl.replace(/\/$/, "");
    this.timeoutMs = options.timeoutMs;
    this.logger = options.logger;
  }

  async generate(request: ProviderGenerateRequest): Promise<ProviderGenerateResponse> {
    const response = await fetch(this.buildUrl("chat/completions"), {
      method: "POST",
      headers: this.buildHeaders(),
      body: JSON.stringify(this.buildRequestBody(request, false)),
      signal: AbortSignal.timeout(this.timeoutMs),
    }).catch((error: unknown) => {
      const message = error instanceof Error ? error.message : "Provider request failed.";
      throw new ProxyError(502, "api_error", message);
    });

    if (!response.ok) {
      throw await readProviderError(response);
    }

    const payload = (await response.json()) as Record<string, unknown>;
    const choices = Array.isArray(payload.choices) ? payload.choices : [];
    const firstChoice = (choices[0] || {}) as Record<string, unknown>;
    const message = (firstChoice.message || {}) as Record<string, unknown>;
    const text = extractText(message.content);

    return {
      id: typeof payload.id === "string" ? payload.id : createMessageId(),
      model: typeof payload.model === "string" ? payload.model : request.model,
      text,
      finishReason:
        typeof firstChoice.finish_reason === "string" ? firstChoice.finish_reason : null,
      usage: usageFromOpenAI(payload.usage),
      raw: payload,
    };
  }

  async *stream(request: ProviderGenerateRequest): AsyncIterable<ProviderStreamEvent> {
    const response = await fetch(this.buildUrl("chat/completions"), {
      method: "POST",
      headers: this.buildHeaders(),
      body: JSON.stringify(this.buildRequestBody(request, true)),
      signal: AbortSignal.timeout(this.timeoutMs),
    }).catch((error: unknown) => {
      const message = error instanceof Error ? error.message : "Provider request failed.";
      throw new ProxyError(502, "api_error", message);
    });

    if (!response.ok) {
      throw await readProviderError(response);
    }

    if (!response.body) {
      throw new ProxyError(502, "api_error", "Provider returned an empty streaming body.");
    }

    let finishReason: string | null = null;
    let usage: ProviderUsage = {};

    for await (const data of iterateSseData(response.body)) {
      if (data === "[DONE]") {
        break;
      }

      const payload = JSON.parse(data) as Record<string, unknown>;
      const choices = Array.isArray(payload.choices) ? payload.choices : [];
      const firstChoice = (choices[0] || {}) as Record<string, unknown>;
      const delta = (firstChoice.delta || {}) as Record<string, unknown>;

      const text = extractDeltaText(delta.content);

      if (text.length > 0) {
        yield {
          type: "text_delta",
          text,
        };
      }

      if (typeof firstChoice.finish_reason === "string") {
        finishReason = firstChoice.finish_reason;
      }

      usage = {
        ...usage,
        ...usageFromOpenAI(payload.usage),
      };
    }

    yield {
      type: "message_stop",
      finishReason,
      usage,
    };
  }

  private buildHeaders(): HeadersInit {
    const headers: Record<string, string> = {
      "content-type": "application/json",
    };

    if (this.apiKey) {
      headers.authorization = `Bearer ${this.apiKey}`;
    }

    return headers;
  }

  private buildUrl(path: string): URL {
    return new URL(path, `${this.baseUrl}/`);
  }

  private buildRequestBody(request: ProviderGenerateRequest, stream: boolean): Record<string, unknown> {
    this.logger.debug("Sending OpenAI-compatible request", {
      model: request.model,
      stream,
      messageCount: request.messages.length,
    });

    return {
      model: request.model,
      messages: request.messages,
      max_tokens: request.maxTokens,
      temperature: request.temperature,
      stop: request.stop,
      stream,
    };
  }
}
