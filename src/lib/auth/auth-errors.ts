import type { AppErrorCode } from '@/lib/errors';

/** Map Supabase Auth errors to our stable codes. Never expose raw provider messages. */
export function mapAuthError(err: { code?: string | null; message?: string | null; status?: number | null } | null | undefined): AppErrorCode {
  if (!err) return 'UNKNOWN';
  switch (err.code) {
    case 'invalid_credentials': return 'INVALID_CREDENTIALS';
    case 'email_not_confirmed': return 'EMAIL_NOT_CONFIRMED';
    case 'weak_password': return 'WEAK_PASSWORD';
    case 'user_already_exists': case 'email_exists': return 'DUPLICATE';
    case 'over_request_rate_limit': case 'over_email_send_rate_limit': case 'over_sms_send_rate_limit': return 'RATE_LIMITED';
    case 'user_banned': return 'ACCOUNT_DISABLED';
    case 'otp_expired': case 'flow_state_expired': case 'flow_state_not_found': case 'bad_code_verifier': return 'INVALID_LINK';
    default: return err.status === 429 ? 'RATE_LIMITED' : 'UNKNOWN';
  }
}
