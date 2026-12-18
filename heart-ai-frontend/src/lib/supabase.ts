import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

/**
 * Null when the Supabase env vars are missing: the app then runs in demo mode
 * (no sign-in, local credits), exactly like the original prototype.
 * Only the public anon key belongs here. RLS limits what it can read.
 * Never put the service_role key in the frontend.
 */
export const supabase: SupabaseClient | null =
  url && anonKey ? createClient(url, anonKey) : null;

export const authEnabled = supabase !== null;

/** Current user's credit balance from the ledger (RLS: own rows only). */
export async function fetchBalance(): Promise<number> {
  if (!supabase) return 0;
  const { data, error } = await supabase.from("credit_balances").select("balance").maybeSingle();
  if (error) throw error;
  return data?.balance ?? 0;
}
