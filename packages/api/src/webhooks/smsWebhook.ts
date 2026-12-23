import { WEBHOOK_SIGNATURE_HEADER } from "../integrations/sms/SmsWebhookClient.ts";
import type { Logger } from "../logging/Logger.ts";
import { ServiceError, type ServiceErrorCode } from "../services/errors.ts";
import type { MessageService } from "../services/MessageService/MessageService.ts";

// A text is a few hundred bytes; anything far larger isn't one.
const MAX_BODY_BYTES = 16_384;

const STATUS_FOR: Record<ServiceErrorCode, number> = {
  UNAUTHORIZED: 401,
  BAD_REQUEST: 400,
  NOT_FOUND: 404,
  CONFLICT: 409,
};

/**
 * POST /webhooks/sms/:teamId. Thin on purpose: it hands the raw body and the
 * signature header to the service, which verifies before doing anything, and
 * maps the outcome to a status. A repeated delivery gets 200 like the first.
 */
export const handleSmsWebhook = async (
  req: Request,
  teamId: string,
  messageService: MessageService,
  log: Logger,
): Promise<Response> => {
  // The header lets an honest oversized request stop early; a chunked one
  // carries no length, so the body is measured too.
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) {
    return new Response("Payload too large", { status: 413 });
  }
  const rawBody = await req.text();
  if (Buffer.byteLength(rawBody) > MAX_BODY_BYTES) {
    return new Response("Payload too large", { status: 413 });
  }
  try {
    await messageService.receive({
      teamId,
      rawBody,
      signature: req.headers.get(WEBHOOK_SIGNATURE_HEADER),
    });
    return new Response("ok", { status: 200 });
  } catch (error) {
    if (error instanceof ServiceError) {
      log.warn({ teamId, code: error.code }, "sms webhook rejected");
      return new Response(error.message, { status: STATUS_FOR[error.code] });
    }
    // A 5xx makes the provider retry; the stored message makes the retry a no-op.
    log.error({ err: error, teamId }, "sms webhook failed");
    return new Response("Internal error", { status: 500 });
  }
};
