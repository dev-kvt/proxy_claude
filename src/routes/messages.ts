import type { FastifyInstance } from "fastify";

import { parseMessagesRequest } from "../schemas/anthropic.js";
import type { MessageService } from "../services/messageService.js";
import { toAnthropicError } from "../utils/errors.js";
import type { Logger } from "../utils/logger.js";
import { writeAnthropicStream } from "../translators/streaming.js";
import { writeSseError } from "../utils/sse.js";

interface MessagesRouteDependencies {
  logger: Logger;
  messageService: MessageService;
}

export function registerMessagesRoute(
  app: FastifyInstance,
  dependencies: MessagesRouteDependencies,
): void {
  app.post("/v1/messages", async (request, reply) => {
    const body = parseMessagesRequest(request.body);

    if (!body.stream) {
      return dependencies.messageService.createMessage(body);
    }

    const prepared = dependencies.messageService.prepareStream(body);
    reply.hijack();

    try {
      await writeAnthropicStream(reply.raw, prepared);
    } catch (error) {
      const anthropicError = toAnthropicError(error);

      dependencies.logger.error("Streaming request failed", {
        statusCode: anthropicError.statusCode,
        error: anthropicError.body.error,
      });

      if (!reply.raw.headersSent) {
        reply.raw.writeHead(anthropicError.statusCode, {
          "content-type": "application/json; charset=utf-8",
        });
        reply.raw.end(JSON.stringify(anthropicError.body));
        return;
      }

      writeSseError(reply.raw, anthropicError.body);
      reply.raw.end();
    }
  });
}
