/** "Remember me" off => Supabase auth cookies become browser-session cookies (no maxAge/expires). */
export const SESSION_ONLY_COOKIE = 'hc_session_only';

export function applySessionPolicy<T extends { maxAge?: number; expires?: Date | number | string } | undefined>(
  options: T,
  sessionOnly: boolean,
): T {
  if (!sessionOnly || !options) return options;
  if (options.maxAge === 0) return options; // cookie deletion must keep working
  const { maxAge: _m, expires: _e, ...rest } = options;
  void _m; void _e;
  return rest as T;
}
