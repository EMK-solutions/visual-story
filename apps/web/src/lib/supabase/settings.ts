export interface SupabaseSettings {
  url: string;
  publishableKey: string;
}

/** The public settings of the Supabase project. Throws when one is missing: check `hasEnvVars` first. */
export function supabaseSettings(): SupabaseSettings {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !publishableKey) {
    throw new Error(
      'Supabase URL and key are required. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.',
    );
  }
  return { url, publishableKey };
}
