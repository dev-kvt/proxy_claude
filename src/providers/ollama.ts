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

interface OllamaProviderOptions {
  baseUrl: string;
  timeoutMs: number;
  logger: Logger;
}

function usageFromOllama(value: Record<string, unknown>): ProviderUsage {
  return {
    inputTokens:
      typeof value.prompt_eval_count === "number" ? value.prompt_eval_count : undefined,
    outputTokens: typeof value.eval_count === "number" ? value.eval_count : undefined,
  };
}

async function readProviderError(response: Response): Promise<ProxyError> {
  const text = await response.text();
  return new ProxyError(502, "api_error", text || "Ollama request failed.");
}

async function* iterateJsonLines(stream: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();

    if (done) {
      buffer += decoder.decode();
      break;
    }

    buffer += decoder.decode(value, { stream: true });

    let newlineIndex = buffer.indexOf("\n");

    while (newlineIndex !== -1) {
      const line = buffer.slice(0, newlineIndex).trim();
      buffer = buffer.slice(newlineIndex + 1);

      if (line.length > 0) {
        yield line;
      }

      newlineIndex = buffer.indexOf("\n");
    }
  }

  const lastLine = buffer.trim();

  if (lastLine.length > 0) {
    yield lastLine;
  }
}

export class OllamaProvider implements Provider {
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly logger: Logger;

  constructor(options: OllamaProviderOptions) {
    this.baseUrl = options.baseUrl.replace(/\/$/, "");
    this.timeoutMs = options.timeoutMs;
    this.logger = options.logger;
  }

  async generate(request: ProviderGenerateRequest): Promise<ProviderGenerateResponse> {
    const response = await fetch(this.buildUrl("api/chat"), {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify(this.buildRequestBody(request, false)),
      signal: AbortSignal.timeout(this.timeoutMs),
    }).catch((error: unknown) => {
      const message = error instanceof Error ? error.message : "Ollama request failed.";
      throw new ProxyError(502, "api_error", message);
    });

    if (!response.ok) {
      throw await readProviderError(response);
    }

    const payload = (await response.json()) as Record<string, unknown>;
    const message = (payload.message || {}) as Record<string, unknown>;

    return {
      id: createMessageId(),
      model: typeof payload.model === "string" ? payload.model : request.model,
      text: typeof message.content === "string" ? message.content : "",
      finishReason: typeof payload.done_reason === "string" ? payload.done_reason : null,
      usage: usageFromOllama(payload),
      raw: payload,
    };
  }

  async *stream(request: ProviderGenerateRequest): AsyncIterable<ProviderStreamEvent> {
    const response = await fetch(this.buildUrl("api/chat"), {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify(this.buildRequestBody(request, true)),
      signal: AbortSignal.timeout(this.timeoutMs),
    }).catch((error: unknown) => {
      const message = error instanceof Error ? error.message : "Ollama request failed.";
      throw new ProxyError(502, "api_error", message);
    });

    if (!response.ok) {
      throw await readProviderError(response);
    }

    if (!response.body) {
      throw new ProxyError(502, "api_error", "Ollama returned an empty streaming body.");
    }

    for await (const line of iterateJsonLines(response.body)) {
      const payload = JSON.parse(line) as Record<string, unknown>;

      if (payload.error) {
        throw new ProxyError(502, "api_error", String(payload.error));
      }

      const message = (payload.message || {}) as Record<string, unknown>;

      if (typeof message.content === "string" && message.content.length > 0) {
        yield {
          type: "text_delta",
          text: message.content,
        };
      }

      if (payload.done === true) {
        yield {
          type: "message_stop",
          finishReason: typeof payload.done_reason === "string" ? payload.done_reason : null,
          usage: usageFromOllama(payload),
          raw: payload,
        };
        return;
      }
    }

    yield {
      type: "message_stop",
      finishReason: null,
      usage: {},
    };
  }

  private buildRequestBody(request: ProviderGenerateRequest, stream: boolean): Record<string, unknown> {
    this.logger.debug("Sending Ollama request", {
      model: request.model,
      stream,
      messageCount: request.messages.length,
    });

    return {
      model: request.model,
      messages: request.messages,
      stream,
      options: {
        num_predict: request.maxTokens,
        temperature: request.temperature,
        stop: request.stop,
      },
    };
  }

  private buildUrl(path: string): URL {
    return new URL(path, `${this.baseUrl}/`);
  }
}
