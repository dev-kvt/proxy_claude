export type LogLevel = "debug" | "info" | "warn" | "error";

export interface Logger {
  debug(message: string, meta?: unknown): void;
  info(message: string, meta?: unknown): void;
  warn(message: string, meta?: unknown): void;
  error(message: string, meta?: unknown): void;
}

const severity: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

function formatMeta(meta: unknown): Record<string, unknown> {
  if (meta === undefined) {
    return {};
  }

  if (meta && typeof meta === "object" && !Array.isArray(meta)) {
    return meta as Record<string, unknown>;
  }

  return { meta };
}

export function createLogger(level: LogLevel): Logger {
  const threshold = severity[level] ?? severity.info;

  function log(currentLevel: LogLevel, message: string, meta?: unknown): void {
    if (severity[currentLevel] < threshold) {
      return;
    }

    const record = {
      time: new Date().toISOString(),
      level: currentLevel,
      message,
      ...formatMeta(meta),
    };

    const rendered = JSON.stringify(record);

    if (currentLevel === "error") {
      console.error(rendered);
      return;
    }

    console.log(rendered);
  }

  return {
    debug(message, meta) {
      log("debug", message, meta);
    },
    info(message, meta) {
      log("info", message, meta);
    },
    warn(message, meta) {
      log("warn", message, meta);
    },
    error(message, meta) {
      log("error", message, meta);
    },
  };
}
