/**
 * Client anon SEM cookies — para leituras públicas (página de agendamento).
 * Não depender de cookies() permite cachear/ISR as páginas públicas.
 */

import { createClient } from "@supabase/supabase-js";

export function createSupabaseAnonClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );
}
