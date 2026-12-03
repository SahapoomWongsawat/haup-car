import { APP_ERROR_CODES, type AppErrorCode } from '@/lib/errors';

const KNOWN = new Set<string>(APP_ERROR_CODES);

/**
 * `?bookingError=` is only a hint for which banner to show after a failed booking attempt.
 * It is user-controlled, so accept known error codes only and never render the raw value.
 */
export function parseBookingError(value: string | string[] | undefined): AppErrorCode | undefined {
  const v = Array.isArray(value) ? value[0] : value;
  return v && KNOWN.has(v) ? (v as AppErrorCode) : undefined;
}
