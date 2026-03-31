import { readFileSync } from "node:fs";

import { ProxyError } from "../utils/errors.js";

function parseModelMap(raw: string, source: string): Record<string, string> {
  try {
    const parsed = JSON.parse(raw) as unknown;

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Model map must be a JSON object.");
    }

    const output: Record<string, string> = {};

    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value !== "string") {
        throw new Error(`Model map entry for "${key}" must be a string.`);
      }

      output[key] = value;
    }

    return output;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invalid model map JSON.";
    throw new ProxyError(500, "api_error", `Failed to parse ${source}: ${message}`);
  }
}

export function loadModelMap(options: {
  modelMapFile?: string;
  modelMapJson?: string;
}): Record<string, string> {
  if (options.modelMapFile) {
    let raw = "";

    try {
      raw = readFileSync(options.modelMapFile, "utf8");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to read model map file.";
      throw new ProxyError(
        500,
        "api_error",
        `Failed to read model map file "${options.modelMapFile}": ${message}`,
      );
    }

    return parseModelMap(raw, `model map file "${options.modelMapFile}"`);
  }

  if (options.modelMapJson) {
    return parseModelMap(options.modelMapJson, "MODEL_MAP_JSON");
  }

  return {};
}

export function resolveProviderModel(
  requestedModel: string,
  modelMap: Record<string, string>,
  defaultModel?: string,
): string {
  return modelMap[requestedModel] ?? defaultModel ?? requestedModel;
}
