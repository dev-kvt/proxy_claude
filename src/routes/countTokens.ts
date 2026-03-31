import type { FastifyInstance } from "fastify";

import { parseCountTokensRequest } from "../schemas/anthropic.js";
import type { MessageService } from "../services/messageService.js";

interface CountTokensRouteDependencies {
  messageService: MessageService;
}

export function registerCountTokensRoute(
  app: FastifyInstance,
  dependencies: CountTokensRouteDependencies,
): void {
  app.post("/v1/messages/count_tokens", async (request) => {
    const body = parseCountTokensRequest(request.body);
    return dependencies.messageService.countTokens(body);
  });
}
