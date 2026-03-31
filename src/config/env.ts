import type { LogLevel } from "../utils/logger.js";
import { loadModelMap } from "./modelMap.js";

export type ProviderKind = "openai" | "ollama";

export interface AppConfig {
  host: string;
  port: number;
  logLevel: LogLevel;
  provider: ProviderKind;
  providerBaseUrl: string;
  providerApiKey?: string;
  providerTimeoutMs: number;
  modelMap: Record<string, string>;
  defaultModel?: string;
}

function readInteger(raw: string | undefined, fallback: number): number {
  if (!raw) {
    return fallback;
  }

  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function readProviderKind(raw: string | undefined): ProviderKind {
  if (raw === "ollama") {
    return "ollama";
  }

  return "openai";
}

function readLogLevel(raw: string | undefined): LogLevel {
  if (raw === "debug" || raw === "info" || raw === "warn" || raw === "error") {
    return raw;
  }

  return "info";
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  return {
    host: env.HOST || "0.0.0.0",
    port: readInteger(env.PORT, 8080),
    logLevel: readLogLevel(env.LOG_LEVEL),
    provider: readProviderKind(env.PROVIDER),
    providerBaseUrl: env.PROVIDER_BASE_URL || "http://127.0.0.1:8000/v1",
    providerApiKey: env.PROVIDER_API_KEY || undefined,
    providerTimeoutMs: readInteger(env.PROVIDER_TIMEOUT_MS, 300_000),
    modelMap: loadModelMap({
      modelMapFile: env.MODEL_MAP_FILE || undefined,
      modelMapJson: env.MODEL_MAP_JSON || undefined,
    }),
    defaultModel: env.DEFAULT_MODEL || undefined,
  };
}
