import { z } from 'zod';

/** Pure schemas (no side effects) so they are unit-testable. */
export const publicEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(20),
  NEXT_PUBLIC_SITE_URL: z.url(),
});

export const serverEnvSchema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),
  DOCUMENT_ENCRYPTION_KEY: z.string().optional(),
  RESEND_API_KEY: z.string().min(1).optional(),
  EMAIL_FROM: z.string().min(3).optional(),
  CRON_SECRET: z.string().min(32).optional(),
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;

/** Names only (never values) of the variables that failed validation. */
export function invalidEnvKeys(schema: z.ZodType, source: Record<string, string | undefined>): string[] {
  const r = schema.safeParse(source);
  if (r.success) return [];
  return [...new Set(r.error.issues.map((i) => String(i.path[0])))];
}
