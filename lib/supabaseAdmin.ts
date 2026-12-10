import { createClient, SupabaseClient } from "@supabase/supabase-js";

export function isSupabaseServerConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return Boolean(
    url &&
      url.startsWith("http") &&
      !url.includes("your-project") &&
      ((serviceKey && !serviceKey.includes("your-service-role-key")) ||
        (anonKey && !anonKey.includes("your-anon-key")))
  );
}

export function getSupabaseAdminClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !url.startsWith("http") || url.includes("your-project")) {
    return null;
  }

  const keyToUse = serviceKey || anonKey;
  if (!keyToUse) return null;

  return createClient(url, keyToUse, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function getSupabaseAnonServerClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !url.startsWith("http") || !anonKey) {
    return null;
  }

  return createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

