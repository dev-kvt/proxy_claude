import Fastify, { type FastifyInstance } from "fastify";

import type { AppConfig } from "./config/env.js";
import { loadConfig } from "./config/env.js";
import type { Provider } from "./providers/base.js";
import { OllamaProvider } from "./providers/ollama.js";
import { OpenAICompatibleProvider } from "./providers/openaiCompatible.js";
import { registerCountTokensRoute } from "./routes/countTokens.js";
import { registerHealthRoute } from "./routes/health.js";
import { registerMessagesRoute } from "./routes/messages.js";
import { MessageService } from "./services/messageService.js";
import { TokenService } from "./services/tokenService.js";
import { toAnthropicError } from "./utils/errors.js";
import { createLogger, type Logger } from "./utils/logger.js";

export interface BuildAppOptions {
  config?: AppConfig;
  logger?: Logger;
  provider?: Provider;
  tokenService?: TokenService;
}

function createProvider(config: AppConfig, logger: Logger): Provider {
  if (config.provider === "ollama") {
    return new OllamaProvider({
      baseUrl: config.providerBaseUrl,
      timeoutMs: config.providerTimeoutMs,
      logger,
    });
  }

  return new OpenAICompatibleProvider({
    apiKey: config.providerApiKey,
    baseUrl: config.providerBaseUrl,
    timeoutMs: config.providerTimeoutMs,
    logger,
  });
}

export function buildApp(options: BuildAppOptions = {}): FastifyInstance {
  const config = options.config ?? loadConfig();
  const logger = options.logger ?? createLogger(config.logLevel);
  const tokenService = options.tokenService ?? new TokenService();
  const provider = options.provider ?? createProvider(config, logger);
  const messageService = new MessageService(provider, tokenService, config);

  const app = Fastify({
    logger: false,
  });

  app.setErrorHandler((error, _request, reply) => {
    const anthropicError = toAnthropicError(error);

    logger.error("Request failed", {
      statusCode: anthropicError.statusCode,
      error: anthropicError.body.error,
    });

    reply.code(anthropicError.statusCode).send(anthropicError.body);
  });

  registerHealthRoute(app);
  registerCountTokensRoute(app, { messageService });
  registerMessagesRoute(app, { logger, messageService });

  return app;
}
