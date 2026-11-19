import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

export function getSupabaseAdmin() {
  if (!url || !serviceKey) throw new Error('Supabase environment variables are not configured. Copy .env.example to .env.local and fill in credentials.');
  return createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
}
