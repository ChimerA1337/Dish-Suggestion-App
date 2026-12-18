export interface AuthConfig {
  supabaseUrl: string;
  publishableKey: string;
  apiUrl: string;
}

/** A key that bypasses all access rules. It must never be in an app. */
function isSecretKey(key: string): boolean {
  if (key.startsWith('sb_secret_')) return true;
  try {
    const payload = key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(payload)).role === 'service_role';
  } catch {
    return false;
  }
}

/** Null, and therefore no login anywhere in the app, unless everything is set and safe. */
export function parseAuthConfig(url?: string, key?: string, apiUrl?: string): AuthConfig | null {
  if (!url?.startsWith('https://') || !key || !apiUrl || isSecretKey(key)) return null;
  const trim = (s: string) => s.replace(/\/+$/, '');
  return { supabaseUrl: trim(url), publishableKey: key, apiUrl: trim(apiUrl) };
}

// Expo only puts these into the app when they are written out like this.
export const envAuthConfig = () =>
  parseAuthConfig(
    process.env.EXPO_PUBLIC_SUPABASE_URL,
    process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    process.env.EXPO_PUBLIC_API_URL,
  );
