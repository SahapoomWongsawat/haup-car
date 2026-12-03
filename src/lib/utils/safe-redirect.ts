/**
 * Only allow same-site relative paths for post-login redirects (prevents open redirects).
 * Accepts "/th/cars/abc?from=...", rejects "//evil.com", "https://evil.com", "/\evil.com", "javascript:".
 */
export function safeNextPath(next: string | null | undefined, fallback = '/'): string {
  if (!next || typeof next !== 'string') return fallback;
  if (!next.startsWith('/') || next.startsWith('//') || next.includes('\\')) return fallback;
  if (/[\u0000-\u001f]/.test(next)) return fallback;
  try {
    const u = new URL(next, 'http://localhost');
    if (u.origin !== 'http://localhost') return fallback;
  } catch {
    return fallback;
  }
  return next;
}
