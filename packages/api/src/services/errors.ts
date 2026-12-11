/**
 * Transport-agnostic error raised by the service layer. Each edge maps `code`
 * (a subset of tRPC's codes, so the tRPC mapping is a passthrough); services
 * never import tRPC.
 */
export type ServiceErrorCode =
  "NOT_FOUND" | "CONFLICT" | "BAD_REQUEST" | "UNAUTHORIZED";

export class ServiceError extends Error {
  constructor(
    public readonly code: ServiceErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "ServiceError";
  }
}
