import 'server-only';

import en from '../../../messages/en.json';
import th from '../../../messages/th.json';
import { getPublicEnv } from '@/lib/env';
import { getServerEnv } from '@/lib/env.server';
import { createServiceClient } from '@/lib/supabase/admin';

type ClaimedEmail = {
  log_id: string; idempotency_key: string; recipient_email: string | null; recipient_locale: string;
  template: string; payload: Record<string, unknown>;
};
type EmailMessages = typeof en;

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);
}

function emailCopy(row: ClaimedEmail) {
  const locale = row.recipient_locale === 'en' ? 'en' : 'th';
  const messages = (locale === 'en' ? en : th) as EmailMessages;
  const typeMap = messages.notifications.types as Record<string, { title: string; body: string }>;
  const copy = typeMap[row.template] ?? typeMap.unknown!;
  const values: Record<string, string> = {};
  for (const [key, value] of Object.entries(row.payload ?? {})) if (typeof value === 'string' || typeof value === 'number') values[key] = String(value).slice(0, 300);
  values.number = values.booking_number ?? '';
  const interpolate = (text: string) => text.replace(/\{([a-zA-Z0-9_]+)\}/g, (_match, key: string) => values[key] ?? '');
  const title = interpolate(copy.title);
  const body = interpolate(copy.body);
  const bookingId = typeof row.payload?.booking_id === 'string' && /^[0-9a-f-]{36}$/i.test(row.payload.booking_id) ? row.payload.booking_id : null;
  const path = row.template.startsWith('admin_')
    ? bookingId ? `/admin/bookings/${bookingId}` : '/admin/bookings'
    : row.template === 'document_rejected' ? '/profile'
      : bookingId ? `/bookings/${bookingId}` : '/notifications';
  const url = `${getPublicEnv().NEXT_PUBLIC_SITE_URL.replace(/\/$/, '')}/${locale}${path}`;
  const html = `<!doctype html><html lang="${locale}"><body style="margin:0;background:#f4f6f8;font-family:Arial,sans-serif;color:#10243e"><main style="max-width:600px;margin:32px auto;padding:28px;background:#fff;border-radius:16px"><h1 style="font-size:22px">${escapeHtml(title)}</h1><p style="font-size:16px;line-height:1.6">${escapeHtml(body)}</p><p><a href="${escapeHtml(url)}" style="display:inline-block;padding:12px 18px;background:#10243e;color:#fff;text-decoration:none;border-radius:8px">${locale === 'th' ? 'เปิด HAUP CAR' : 'Open HAUP CAR'}</a></p></main></body></html>`;
  return { title, body, url, html };
}

export async function flushEmailOutbox(limit = 20) {
  const { RESEND_API_KEY, EMAIL_FROM } = getServerEnv();
  if (!RESEND_API_KEY || !EMAIL_FROM) throw new Error('EMAIL_PROVIDER_NOT_CONFIGURED');
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc('claim_email_notifications', { p_limit: limit });
  if (error) throw new Error(`EMAIL_CLAIM_FAILED:${error.code ?? 'UNKNOWN'}`);
  const rows = (data ?? []) as ClaimedEmail[];
  let sent = 0; let failed = 0;
  for (const row of rows) {
    let success = false; let providerId: string | null = null; let lastError: string | null = null;
    if (!row.recipient_email) lastError = 'Recipient email address is unavailable';
    else {
      try {
        const copy = emailCopy(row);
        const response = await fetch('https://api.resend.com/emails', {
          method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(12_000),
          headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': row.idempotency_key },
          body: JSON.stringify({ from: EMAIL_FROM, to: [row.recipient_email], subject: copy.title, html: copy.html, text: `${copy.body}\n\n${copy.url}` }),
        });
        if (response.ok) {
          success = true;
          const result = await response.json().catch(() => ({})) as { id?: string };
          providerId = result.id ?? null;
        } else {
          const details = (await response.text()).slice(0, 400);
          lastError = `Resend ${response.status}: ${details}`;
        }
      } catch (error) {
        lastError = error instanceof Error ? error.message.slice(0, 400) : 'Email request failed';
      }
    }
    const { error: finishError } = await supabase.rpc('finish_email_notification', {
      p_log_id: row.log_id, p_success: success, p_error: lastError, p_provider_message_id: providerId,
    });
    if (finishError) failed++;
    else if (success) sent++;
    else failed++;
  }
  return { claimed: rows.length, sent, failed };
}
