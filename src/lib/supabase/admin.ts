import 'server-only';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { getPublicEnv } from '@/lib/env';
import { getServerEnv } from '@/lib/env.server';

/**
 * Service-role client: BYPASSES RLS. Only for trusted server code that has ALREADY authorized the caller
 * (e.g. inviting an admin, flushing the email outbox). Never import from a Client Component.
 */
export function createServiceClient() {
  return createSupabaseClient(getPublicEnv().NEXT_PUBLIC_SUPABASE_URL, getServerEnv().SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
