import { publicEnvSchema, type PublicEnv } from './env.schema';

/**
 * NEXT_PUBLIC_* must be referenced literally so Next.js can inline them in the browser bundle.
 * Fails fast with variable NAMES only (values are never logged).
 */
export function getPublicEnv(): PublicEnv {
  const parsed = publicEnvSchema.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  });
  if (!parsed.success) {
    const keys = [...new Set(parsed.error.issues.map((i) => String(i.path[0])))].join(', ');
    throw new Error(`Invalid or missing environment variables: ${keys}. See .env.example`);
  }
  return parsed.data;
}
