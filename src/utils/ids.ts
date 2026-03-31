import { randomUUID } from "node:crypto";

export function createMessageId(): string {
  return `msg_${randomUUID().replaceAll("-", "")}`;
}

export function createRequestId(): string {
  return `req_${randomUUID().replaceAll("-", "")}`;
}
