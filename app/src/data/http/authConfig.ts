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

const LOCAL_HOST =
  /^(localhost|127(\.\d{1,3}){3}|10(\.\d{1,3}){3}|192\.168(\.\d{1,3}){2}|172\.(1[6-9]|2\d|3[01])(\.\d{1,3}){2})$/;

/** https, or plain http to this computer or a private network, as when developing. */
function isSafeUrl(url: string): boolean {
  // Matched by hand: React Native's `URL` cannot be relied on for the host.
  const parts = /^(https?):\/\/([^/?#:@]+)(:\d+)?([/?#]|$)/i.exec(url);
  return !!parts && (parts[1].toLowerCase() === 'https' || LOCAL_HOST.test(parts[2]));
}

/** Null, and therefore no login anywhere in the app, unless everything is set and safe. */
export function parseAuthConfig(url?: string, key?: string, apiUrl?: string): AuthConfig | null {
  if (!url || !key || !apiUrl) return null;
  // For the developer. The setting's name only: its value may be a secret.
  const refuse = (setting: string, why: string) => {
    console.warn(`Login is off: ${setting} ${why} See app/README.md.`);
    return null;
  };
  if (isSecretKey(key)) {
    return refuse(
      'EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
      'holds a secret key. It has been built into the app: replace the key in Supabase.',
    );
  }
  if (!isSafeUrl(url)) return refuse('EXPO_PUBLIC_SUPABASE_URL', 'must be an https address.');
  if (!isSafeUrl(apiUrl)) return refuse('EXPO_PUBLIC_API_URL', 'must be an https address.');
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
