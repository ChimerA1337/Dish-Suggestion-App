import { createAccountApi } from '../../src/data/http/accountApi';
import { AuthConfig } from '../../src/data/http/authConfig';
import { createSupabaseAuth } from '../../src/data/http/supabaseAuth';
import { TokenStore } from '../../src/data/repositories';
import { StoredLogin } from '../../src/models/auth';
import { createAuthService } from '../../src/services/createAuthService';

/** Supabase Auth and our account routes, in memory. Nothing leaves the test. */

export const CONFIG: AuthConfig = {
  supabaseUrl: 'https://fake.supabase.test',
  publishableKey: 'sb_publishable_fake',
  apiUrl: 'http://api.test',
};
export const CODE = '123456';

export function fakeServer() {
  let n = 0;
  const access = new Map<string, string>(); // token → email
  const refresh = new Map<string, string>(); // unused refresh tokens → email
  const accounts = new Set<string>();
  const server = {
    calls: [] as string[],
    accounts,
    offline: false,
    /** Routes that answer only when this resolves. */
    holding: {} as Record<string, Promise<void>>,
    /** Status to answer with instead, by route. */
    failing: {} as Record<string, number>,
    expireAccessTokens: () => access.clear(),
    revokeRefreshTokens: () => refresh.clear(),
    deleteAccountElsewhere: (email: string) => accounts.delete(email),
    count: (route: string) => server.calls.filter((c) => c === route).length,
    fetch: (async (input: string, init: RequestInit) => {
      const route = `${init.method} ${input.replace(/^https?:\/\/[^/]+/, '')}`;
      server.calls.push(route);
      await new Promise((resolve) => setTimeout(resolve, 1));
      await server.holding[route];
      if (server.offline) throw new TypeError('Network request failed');
      const reply = (status: number, body: unknown = {}) => ({
        ok: status < 300,
        status,
        json: async () => body,
        text: async () => JSON.stringify(body),
      });
      if (server.failing[route]) return reply(server.failing[route]);
      const body = init.body ? JSON.parse(init.body as string) : {};
      const session = (email: string) => {
        const tokens = { access_token: `access-${++n}`, refresh_token: `refresh-${n}`, user: { email } };
        access.set(tokens.access_token, email);
        refresh.set(tokens.refresh_token, email);
        return reply(200, tokens);
      };

      if (route === 'POST /auth/v1/otp') return reply(200);
      if (route === 'POST /auth/v1/verify') return body.token === CODE ? session(body.email) : reply(403);
      if (route === 'POST /auth/v1/token?grant_type=refresh_token') {
        const email = refresh.get(body.refresh_token);
        refresh.delete(body.refresh_token); // one use only
        return email ? session(email) : reply(400, { code: 400, error_code: 'refresh_token_not_found' });
      }
      if (route === 'POST /auth/v1/logout?scope=local') return reply(204);

      const email = access.get((init.headers as Record<string, string>).Authorization?.slice(7));
      if (!email) return reply(401, { detail: 'not logged in' });
      if (route === 'POST /api/account') {
        accounts.add(email);
        return reply(200);
      }
      if (!accounts.has(email)) return reply(404, { detail: 'account not found' });
      if (route === 'GET /api/account/export') return reply(200, { users: [{ email }] });
      if (route === 'DELETE /api/account') {
        accounts.delete(email);
        return reply(204);
      }
      return reply(404, { detail: 'Not Found' });
    }) as unknown as typeof fetch,
  };
  return server;
}

export function memoryStore(initial: StoredLogin | null = null) {
  let login = initial;
  const store: TokenStore & { current: () => StoredLogin | null } = {
    current: () => login,
    get: async () => login,
    set: async (next) => {
      login = next;
    },
    clear: async () => {
      login = null;
    },
  };
  return store;
}

export function fakeAuth(server = fakeServer(), store = memoryStore()) {
  const auth = createAuthService(
    createSupabaseAuth(CONFIG, server.fetch),
    createAccountApi(CONFIG, server.fetch),
    store,
  );
  return { auth, server, store };
}
