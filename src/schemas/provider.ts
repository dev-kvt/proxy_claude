export type ProviderMessageRole = "system" | "user" | "assistant" | "tool";

export interface ProviderMessage {
  role: ProviderMessageRole;
  content: string;
}

export interface ProviderGenerateRequest {
  model: string;
  messages: ProviderMessage[];
  maxTokens: number;
  temperature?: number;
  stop?: string[];
}

export interface ProviderUsage {
  inputTokens?: number;
  outputTokens?: number;
}

export interface ProviderGenerateResponse {
  id: string;
  model: string;
  text: string;
  finishReason: string | null;
  usage: ProviderUsage;
  raw?: unknown;
}

export type ProviderStreamEvent =
  | {
      type: "text_delta";
      text: string;
    }
  | {
      type: "message_stop";
      finishReason: string | null;
      usage: ProviderUsage;
      raw?: unknown;
    };
