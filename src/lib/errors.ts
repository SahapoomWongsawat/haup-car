/** Stable error codes raised by SQL functions (RAISE EXCEPTION '<CODE>'). Translated via messages/*.json `errors.*`. */
export const APP_ERROR_CODES = [
  'NOT_AUTHENTICATED', 'FORBIDDEN', 'ACCOUNT_DISABLED', 'EMAIL_NOT_VERIFIED', 'PROFILE_INCOMPLETE',
  'DOCUMENTS_INCOMPLETE', 'DOCUMENTS_NOT_VERIFIED', 'CUSTOMER_TYPE_LOCKED', 'DOCUMENT_ALREADY_PENDING', 'DOCUMENT_LOCKED_AFTER_VERIFICATION',
  'DOCUMENT_CONSENT_REQUIRED', 'DOCUMENT_ENCRYPTION_NOT_CONFIGURED', 'INVALID_DOCUMENT_METADATA',
  'INVALID_DOCUMENT_TYPE', 'INVALID_DOCUMENT_SIDE', 'CONSENT_RECORD_IMMUTABLE',
  'INVALID_CHAT_MESSAGE', 'CHAT_ALREADY_ASSIGNED', 'CHAT_MESSAGE_IMMUTABLE',
  'BOOKING_CONFLICT', 'MAINTENANCE_CONFLICT', 'INVALID_PERIOD', 'PICKUP_TOO_SOON', 'PERIOD_TOO_LONG',
  'CAR_NOT_FOUND', 'BOOKING_NOT_FOUND', 'PAYMENT_NOT_FOUND', 'NOT_FOUND',
  'INVALID_STATUS', 'REASON_REQUIRED', 'CANCEL_WINDOW_PASSED', 'RENTAL_NOT_STARTED',
  'INVALID_AMOUNT', 'OVERPAYMENT', 'REFUND_EXCEEDS_PAID', 'BOOKING_NOT_PAYABLE', 'INVALID_SLIP_PATH',
  'DESCRIPTION_REQUIRED', 'CANNOT_CHANGE_OWN_ROLE', 'ONLY_SUPER_ADMIN_CAN_MANAGE_SUPER_ADMIN',
  'INVALID_ROLE', 'LAST_SUPER_ADMIN', 'CANNOT_MODIFY_SELF',
  'INVALID_CREDENTIALS', 'EMAIL_NOT_CONFIRMED', 'WEAK_PASSWORD', 'INVALID_LINK',
  'VALIDATION_FAILED', 'DUPLICATE', 'RATE_LIMITED', 'UNKNOWN',
] as const;
export type AppErrorCode = (typeof APP_ERROR_CODES)[number];

const KNOWN = new Set<string>(APP_ERROR_CODES);

type DbErrorLike = { message?: string | null; code?: string | null } | null | undefined;

export function mapDbError(err: DbErrorLike): AppErrorCode {
  if (!err) return 'UNKNOWN';
  const msg = err.message ?? '';
  if (KNOWN.has(msg)) return msg as AppErrorCode;
  switch (err.code) {
    case '42501': return 'FORBIDDEN';       // insufficient_privilege (RLS / grants)
    case '23P01': return 'BOOKING_CONFLICT'; // exclusion_violation (safety net; RPCs already translate)
    case '23505': return 'DUPLICATE';       // unique_violation
    case 'HC401': return 'NOT_AUTHENTICATED';
    case 'HC403': return 'FORBIDDEN';
    case 'HC404': return 'NOT_FOUND';
    default: return 'UNKNOWN';
  }
}

export function httpStatusFor(code: AppErrorCode): number {
  switch (code) {
    case 'NOT_AUTHENTICATED': case 'INVALID_CREDENTIALS': return 401;
    case 'FORBIDDEN': case 'ACCOUNT_DISABLED': case 'EMAIL_NOT_VERIFIED':
    case 'CANNOT_CHANGE_OWN_ROLE': case 'CANNOT_MODIFY_SELF': case 'ONLY_SUPER_ADMIN_CAN_MANAGE_SUPER_ADMIN': return 403;
    case 'CAR_NOT_FOUND': case 'BOOKING_NOT_FOUND': case 'PAYMENT_NOT_FOUND': case 'NOT_FOUND': return 404;
    case 'BOOKING_CONFLICT': case 'MAINTENANCE_CONFLICT': case 'DUPLICATE': case 'CHAT_ALREADY_ASSIGNED': return 409;
    case 'RATE_LIMITED': return 429;
    case 'UNKNOWN': return 500;
    default: return 422;
  }
}

/** Uniform return type for Server Actions. Never throw raw DB errors to the client. */
export type ActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; error: AppErrorCode; fieldErrors?: Record<string, string[]> };
