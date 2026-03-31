import { ProxyError } from "../utils/errors.js";

export type AnthropicRole = "user" | "assistant";
export type AnthropicStopReason = "end_turn" | "max_tokens" | "stop_sequence" | "tool_use";

export interface AnthropicTextBlock {
  type: "text";
  text: string;
}

export interface AnthropicUnknownBlock {
  type: string;
  [key: string]: unknown;
}

export type AnthropicContentBlock = AnthropicTextBlock | AnthropicUnknownBlock;

export interface AnthropicMessage {
  role: AnthropicRole;
  content: string | AnthropicContentBlock[];
}

export interface AnthropicMessagesRequest {
  model: string;
  max_tokens: number;
  messages: AnthropicMessage[];
  system?: string | AnthropicContentBlock[];
  stream?: boolean;
  temperature?: number;
  stop_sequences?: string[];
  tools?: unknown[];
  tool_choice?: unknown;
}

export interface AnthropicCountTokensRequest {
  model: string;
  messages: AnthropicMessage[];
  system?: string | AnthropicContentBlock[];
  tools?: unknown[];
}

export interface AnthropicMessagesResponse {
  id: string;
  type: "message";
  role: "assistant";
  model: string;
  content: AnthropicTextBlock[];
  stop_reason: AnthropicStopReason | null;
  stop_sequence: string | null;
  usage: {
    input_tokens: number;
    output_tokens: number;
  };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function readRequiredString(value: unknown, field: string): string {
  if (typeof value !== "string" || value.length === 0) {
    throw new ProxyError(400, "invalid_request_error", `${field} must be a non-empty string.`);
  }

  return value;
}

function readOptionalNumber(value: unknown, field: string): number | undefined {
  if (value === undefined) {
    return undefined;
  }

  if (typeof value !== "number" || Number.isNaN(value)) {
    throw new ProxyError(400, "invalid_request_error", `${field} must be a number.`);
  }

  return value;
}

function readOptionalBoolean(value: unknown, field: string): boolean | undefined {
  if (value === undefined) {
    return undefined;
  }

  if (typeof value !== "boolean") {
    throw new ProxyError(400, "invalid_request_error", `${field} must be a boolean.`);
  }

  return value;
}

function parseContentBlock(value: unknown): AnthropicContentBlock {
  if (!isObject(value) || typeof value.type !== "string") {
    throw new ProxyError(400, "invalid_request_error", "Content blocks must be objects with a string type.");
  }

  if (value.type === "text") {
    return {
      type: "text",
      text: readRequiredString(value.text, "content[].text"),
    };
  }

  return value as AnthropicUnknownBlock;
}

function parseContent(value: unknown, field: string): string | AnthropicContentBlock[] {
  if (typeof value === "string") {
    return value;
  }

  if (!Array.isArray(value)) {
    throw new ProxyError(
      400,
      "invalid_request_error",
      `${field} must be either a string or an array of content blocks.`,
    );
  }

  return value.map(parseContentBlock);
}

function parseMessage(value: unknown, index: number): AnthropicMessage {
  if (!isObject(value)) {
    throw new ProxyError(400, "invalid_request_error", `messages[${index}] must be an object.`);
  }

  const role = value.role;

  if (role !== "user" && role !== "assistant") {
    throw new ProxyError(
      400,
      "invalid_request_error",
      `messages[${index}].role must be either "user" or "assistant".`,
    );
  }

  return {
    role,
    content: parseContent(value.content, `messages[${index}].content`),
  };
}

function parseMessages(value: unknown): AnthropicMessage[] {
  if (!Array.isArray(value)) {
    throw new ProxyError(400, "invalid_request_error", "messages must be an array.");
  }

  return value.map(parseMessage);
}

function parseSystem(value: unknown): string | AnthropicContentBlock[] | undefined {
  if (value === undefined) {
    return undefined;
  }

  return parseContent(value, "system");
}

function parseStringArray(value: unknown, field: string): string[] | undefined {
  if (value === undefined) {
    return undefined;
  }

  if (!Array.isArray(value) || value.some((entry) => typeof entry !== "string")) {
    throw new ProxyError(400, "invalid_request_error", `${field} must be an array of strings.`);
  }

  return value as string[];
}

export function parseMessagesRequest(body: unknown): AnthropicMessagesRequest {
  if (!isObject(body)) {
    throw new ProxyError(400, "invalid_request_error", "Request body must be an object.");
  }

  const maxTokens = readOptionalNumber(body.max_tokens, "max_tokens");

  if (!maxTokens || maxTokens <= 0) {
    throw new ProxyError(400, "invalid_request_error", "max_tokens must be a positive number.");
  }

  return {
    model: readRequiredString(body.model, "model"),
    max_tokens: maxTokens,
    messages: parseMessages(body.messages),
    system: parseSystem(body.system),
    stream: readOptionalBoolean(body.stream, "stream"),
    temperature: readOptionalNumber(body.temperature, "temperature"),
    stop_sequences: parseStringArray(body.stop_sequences, "stop_sequences"),
    tools: Array.isArray(body.tools) ? body.tools : undefined,
    tool_choice: body.tool_choice,
  };
}

export function parseCountTokensRequest(body: unknown): AnthropicCountTokensRequest {
  if (!isObject(body)) {
    throw new ProxyError(400, "invalid_request_error", "Request body must be an object.");
  }

  return {
    model: readRequiredString(body.model, "model"),
    messages: parseMessages(body.messages),
    system: parseSystem(body.system),
    tools: Array.isArray(body.tools) ? body.tools : undefined,
  };
}
