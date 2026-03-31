export type AnthropicErrorType =
  | "invalid_request_error"
  | "authentication_error"
  | "permission_error"
  | "not_found_error"
  | "rate_limit_error"
  | "api_error"
  | "overloaded_error";

export class ProxyError extends Error {
  readonly statusCode: number;
  readonly errorType: AnthropicErrorType;
  readonly details?: unknown;

  constructor(
    statusCode: number,
    errorType: AnthropicErrorType,
    message: string,
    details?: unknown,
  ) {
    super(message);
    this.name = "ProxyError";
    this.statusCode = statusCode;
    this.errorType = errorType;
    this.details = details;
  }
}

export interface AnthropicErrorBody {
  type: "error";
  error: {
    type: AnthropicErrorType;
    message: string;
  };
}

export interface AnthropicErrorResponse {
  statusCode: number;
  body: AnthropicErrorBody;
}

export function toAnthropicError(error: unknown): AnthropicErrorResponse {
  if (error instanceof ProxyError) {
    return {
      statusCode: error.statusCode,
      body: {
        type: "error",
        error: {
          type: error.errorType,
          message: error.message,
        },
      },
    };
  }

  if (error instanceof Error) {
    return {
      statusCode: 500,
      body: {
        type: "error",
        error: {
          type: "api_error",
          message: error.message || "Unexpected proxy error.",
        },
      },
    };
  }

  return {
    statusCode: 500,
    body: {
      type: "error",
      error: {
        type: "api_error",
        message: "Unexpected proxy error.",
      },
    },
  };
}
