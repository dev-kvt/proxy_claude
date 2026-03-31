import type {
  ProviderGenerateRequest,
  ProviderGenerateResponse,
  ProviderStreamEvent,
} from "../schemas/provider.js";

export interface Provider {
  generate(request: ProviderGenerateRequest): Promise<ProviderGenerateResponse>;
  stream(request: ProviderGenerateRequest): AsyncIterable<ProviderStreamEvent>;
}
