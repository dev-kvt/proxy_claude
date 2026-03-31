import type { AppConfig } from "../config/env.js";
import type { AnthropicCountTokensRequest, AnthropicMessagesRequest } from "../schemas/anthropic.js";
import { providerResponseToAnthropic } from "../translators/providerToAnthropic.js";
import { anthropicToProvider } from "../translators/anthropicToProvider.js";
import { assertTextOnlyRequest } from "../translators/tools.js";
import { createMessageId } from "../utils/ids.js";
import type { Provider } from "../providers/base.js";
import { TokenService } from "./tokenService.js";

export interface PreparedStreamMessage {
  messageId: string;
  requestedModel: string;
  inputTokens: number;
  providerEvents: ReturnType<Provider["stream"]>;
}

export class MessageService {
  private readonly provider: Provider;
  private readonly tokenService: TokenService;
  private readonly config: Pick<AppConfig, "modelMap" | "defaultModel">;

  constructor(
    provider: Provider,
    tokenService: TokenService,
    config: Pick<AppConfig, "modelMap" | "defaultModel">,
  ) {
    this.provider = provider;
    this.tokenService = tokenService;
    this.config = config;
  }

  async createMessage(request: AnthropicMessagesRequest) {
    assertTextOnlyRequest(request);

    const providerRequest = anthropicToProvider(request, this.config);
    const estimatedInputTokens = this.tokenService.countInputTokens(request);
    const providerResponse = await this.provider.generate(providerRequest);
    const inputTokens = providerResponse.usage.inputTokens ?? estimatedInputTokens;
    const outputTokens =
      providerResponse.usage.outputTokens ??
      this.tokenService.estimateTextTokens(providerResponse.text);

    return providerResponseToAnthropic({
      requestedModel: request.model,
      providerResponse,
      inputTokens,
      outputTokens,
    });
  }

  prepareStream(request: AnthropicMessagesRequest): PreparedStreamMessage {
    assertTextOnlyRequest(request);

    const providerRequest = anthropicToProvider(request, this.config);

    return {
      messageId: createMessageId(),
      requestedModel: request.model,
      inputTokens: this.tokenService.countInputTokens(request),
      providerEvents: this.provider.stream(providerRequest),
    };
  }

  countTokens(request: AnthropicCountTokensRequest): { input_tokens: number } {
    assertTextOnlyRequest(request);

    return {
      input_tokens: this.tokenService.countInputTokens(request),
    };
  }
}
