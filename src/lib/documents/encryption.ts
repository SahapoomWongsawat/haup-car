import 'server-only';
import { createCipheriv, randomBytes } from 'node:crypto';
import { getServerEnv } from '@/lib/env.server';

/** AES-256-GCM envelope: version, IV, auth tag and ciphertext, all base64url. */
export function encryptDocumentNumber(value: string): string {
  const rawKey = getServerEnv().DOCUMENT_ENCRYPTION_KEY;
  if (!rawKey) throw new Error('DOCUMENT_ENCRYPTION_NOT_CONFIGURED');
  const key = Buffer.from(rawKey, 'base64');
  if (key.length !== 32) throw new Error('DOCUMENT_ENCRYPTION_NOT_CONFIGURED');
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1.${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

export function maskDocumentNumber(value: string): string {
  const normalized = value.replace(/\s+/g, '');
  const visible = normalized.slice(-4);
  return `${'•'.repeat(Math.max(4, normalized.length - visible.length))}${visible}`;
}
