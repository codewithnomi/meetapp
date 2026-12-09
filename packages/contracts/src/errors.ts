// The one error format every endpoint uses (docs/engineering/backend.md, AC-F00-20).
import { z } from "zod";

export const ERROR_CODES = [
  "BAD_REQUEST",
  "NOT_FOUND",
  "INTERNAL_ERROR",
  // F01: signing in and terms.
  "UNAUTHORIZED",
  "FORBIDDEN",
  "TERMS_REQUIRED",
  "PASSWORD_WEAK",
  "TOO_MANY_ATTEMPTS",
  /** F13: the hourly limit on meeting emails (with retryAfterSeconds). */
  "TOO_MANY_EMAILS",
  "CODE_INVALID",
  "CODE_EXPIRED",
  "PASSWORD_WRONG",
  "SIGN_IN_CANCELLED",
  "PROVIDER_EMAIL_UNVERIFIED",
  // F01: workspaces.
  "PERSONAL_WORKSPACE",
  "OWNER_MUST_TRANSFER",
  "WORKSPACE_LIMIT",
  "ALREADY_MEMBER",
  "INVITATION_GONE",
  "PENDING_REQUEST",
  "ALREADY_DECIDED",
  "REQUEST_EXPIRED",
  "PHOTO_INVALID",
  // F02: meetings.
  "MEETING_NOT_FOUND",
  "MEETING_EXPIRED",
  "MEETING_LOCKED",
  "MEETING_FULL",
  "LOBBY_FULL",
  "GUESTS_NOT_ALLOWED",
  // F03: meeting chat.
  "CHAT_OFF",
  "CHAT_TOO_FAST",
  "CHAT_INVALID",
  "CHAT_EDIT_ENDED",
  "CHAT_PINS_FULL",
  "CHAT_POLL_CLOSED",
  "CHAT_FILE_TOO_BIG",
  "CHAT_FILE_TYPE",
  "CHAT_FILE_RATE",
  "CHAT_MEETING_FILES_FULL",
  "CHAT_GIFS_OFF",
  // F14: chats.
  "CHAT_PIN_LIMIT",
  "CHAT_GROUP_FULL",
  "CHAT_READ_ONLY",
  "CHAT_OUTSIDE_OFF",
  "CHAT_REQUEST_LIMIT",
  // F18: meeting chats outside a call.
  "CHAT_IN_MEETING_ONLY",
  "CHAT_MEETING_CANCELLED",
  // F15: calls from chats.
  "CALL_FULL",
  "CALL_ENDED",
  "RING_OVER",
  "CALL_RATE",
  "CALL_DEVICES",
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export const errorResponseSchema = z
  .object({
    error: z.object({
      code: z.enum(ERROR_CODES),
      message: z.string(),
      requestId: z.string(),
      details: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
      /** With TOO_MANY_ATTEMPTS or TOO_MANY_EMAILS: seconds until trying again works (also in the Retry-After header). */
      retryAfterSeconds: z.number().int().positive().optional(),
    }),
  })
  .meta({ id: "ErrorResponse", description: "Standard error body. Quote the requestId when reporting a problem." });

export type ErrorResponse = z.infer<typeof errorResponseSchema>;
