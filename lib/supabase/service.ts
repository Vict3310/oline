import { createClient } from "@supabase/supabase-js";

/**
 * Server-only Supabase client. Returns null until the project is connected so
 * the public site keeps working locally without credentials.
 */
export function getServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) return null;

  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
