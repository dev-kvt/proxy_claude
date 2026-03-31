import type { ServerResponse } from "node:http";

export interface SseFrame {
  event: string;
  data: unknown;
}

export function initSse(response: ServerResponse): void {
  response.writeHead(200, {
    "content-type": "text/event-stream; charset=utf-8",
    "cache-control": "no-cache, no-transform",
    connection: "keep-alive",
  });
}

export function writeSseEvent(response: ServerResponse, frame: SseFrame): void {
  response.write(`event: ${frame.event}\n`);
  response.write(`data: ${JSON.stringify(frame.data)}\n\n`);
}

export function writeSseError(response: ServerResponse, error: unknown): void {
  const payload =
    error && typeof error === "object" && "type" in error
      ? error
      : {
          type: "error",
          error: {
            type: "api_error",
            message: "Unexpected streaming error.",
          },
        };

  writeSseEvent(response, {
    event: "error",
    data: payload,
  });
}
