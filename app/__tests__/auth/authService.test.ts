import { parseAuthConfig } from '../../src/data/http/authConfig';
import { AuthService } from '../../src/services/types';
import { CODE, fakeAuth, fakeServer } from './fakeServer';

const EMAIL = 'anna@example.se';
const REFRESH = 'POST /auth/v1/token?grant_type=refresh_token';
const CREATE = 'POST /api/account';

async function signedIn(server = fakeServer()) {
  const ctx = fakeAuth(server);
  await ctx.auth.restore();
  await ctx.auth.requestCode(EMAIL);
  await ctx.auth.signIn(EMAIL, CODE);
  return ctx;
}

const code = (promise: Promise<unknown>) =>
  promise.then(
    () => 'no error',
    (e) => e.code,
  );

describe('configuration', () => {
  const url = 'https://x.supabase.co';
  const api = 'http://192.168.1.2:8000/';

  it('is off unless everything is set', () => {
    expect(parseAuthConfig()).toBeNull();
    expect(parseAuthConfig(url, 'sb_publishable_x')).toBeNull();
    expect(parseAuthConfig('', '', '')).toBeNull();
    expect(parseAuthConfig(url, 'sb_publishable_x', api)?.apiUrl).toBe('http://192.168.1.2:8000');
  });

  it('refuses a secret key', () => {
    const jwt = (role: string) => `x.${btoa(JSON.stringify({ role }))}.y`;
    expect(parseAuthConfig(url, 'sb_secret_x', api)).toBeNull();
    expect(parseAuthConfig(url, jwt('service_role'), api)).toBeNull();
    expect(parseAuthConfig(url, jwt('anon'), api)).not.toBeNull();
  });
});

describe('signing in', () => {
  it('verifies the code, creates the account and keeps only the refresh token and address', async () => {
    const { auth, server, store } = await signedIn();
    expect(auth.state()).toEqual({ status: 'signedIn', email: EMAIL });
    expect(server.accounts).toContain(EMAIL);
    expect(store.current()).toEqual({ refreshToken: expect.any(String), email: EMAIL });
    expect(JSON.stringify(store.current())).not.toContain('access');
  });

  it('rejects a wrong code', async () => {
    const { auth, store } = fakeAuth();
    await auth.restore();
    expect(await code(auth.signIn(EMAIL, '000000'))).toBe('wrongCode');
    expect(auth.state().status).toBe('signedOut');
    expect(store.current()).toBeNull();
  });

  it('can retry the account call without a new code', async () => {
    const { auth, server, store } = fakeAuth();
    await auth.restore();
    server.failing[CREATE] = 503;
    expect(await code(auth.signIn(EMAIL, CODE))).toBe('server');
    expect(store.current()).toBeNull();
    server.failing = {};
    await auth.signIn(EMAIL, CODE);
    expect(server.count('POST /auth/v1/verify')).toBe(1);
    expect(auth.state().status).toBe('signedIn');
  });
});

describe('refreshing', () => {
  it('refreshes once when several calls are turned away at the same time', async () => {
    const { auth, server } = await signedIn();
    server.expireAccessTokens();
    await Promise.all([auth.exportData(), auth.exportData(), auth.exportData()]);
    expect(server.count(REFRESH)).toBe(1);
  });

  it('keeps the user signed in without network, and on a server error', async () => {
    const { auth, server, store } = await signedIn();
    server.expireAccessTokens();
    server.failing[REFRESH] = 500;
    expect(await code(auth.exportData())).toBe('server');
    server.failing = {};
    server.offline = true;
    expect(await code(auth.exportData())).toBe('network');
    expect(auth.state().status).toBe('signedIn');
    expect(store.current()).not.toBeNull();
    server.offline = false;
    await expect(auth.exportData()).resolves.toContain(EMAIL);
  });

  it('signs out when the refresh token is rejected', async () => {
    const { auth, server, store } = await signedIn();
    server.expireAccessTokens();
    server.revokeRefreshTokens();
    expect(await code(auth.exportData())).toBe('sessionEnded');
    expect(auth.state()).toEqual({ status: 'signedOut', notice: 'sessionEnded' });
    expect(store.current()).toBeNull();
  });

  it('restores a stored login at the next start, also offline', async () => {
    const { server, store } = await signedIn();
    server.offline = true;
    const next = fakeAuth(server, store).auth;
    await next.restore();
    expect(next.state()).toEqual({ status: 'signedIn', email: EMAIL });
    server.offline = false;
    await expect(next.exportData()).resolves.toContain(EMAIL);
  });

  it('does not bring a login back when the user signs out during a refresh', async () => {
    const { auth, server, store } = await signedIn();
    server.expireAccessTokens();
    const call = code(auth.exportData());
    await new Promise((resolve) => setTimeout(resolve, 2));
    await auth.signOut();
    await call;
    expect(auth.state().status).toBe('signedOut');
    expect(store.current()).toBeNull();
  });
});

describe('the account', () => {
  it('is never created again by itself after being deleted', async () => {
    const { auth, server, store } = await signedIn();
    server.deleteAccountElsewhere(EMAIL);
    expect(await code(auth.exportData())).toBe('accountGone');
    expect(auth.state()).toEqual({ status: 'signedOut', notice: 'accountGone' });
    expect(store.current()).toBeNull();
    expect(server.count(CREATE)).toBe(1);
  });

  it('does not take a wrong address for a deleted account', async () => {
    const { auth, server } = await signedIn();
    server.failing['GET /api/account/export'] = 404;
    expect(await code(auth.exportData())).toBe('server');
    expect(auth.state().status).toBe('signedIn');
  });

  it('is deleted only with a new code, and then signs out', async () => {
    const { auth, server, store } = await signedIn();
    expect(await code(auth.deleteAccount('000000'))).toBe('wrongCode');
    expect(server.accounts).toContain(EMAIL);
    await auth.deleteAccount(CODE);
    expect(server.accounts).not.toContain(EMAIL);
    expect(auth.state()).toEqual({ status: 'signedOut' });
    expect(store.current()).toBeNull();
  });

  it('never puts a token in an error or a log', async () => {
    const logs = (['log', 'warn', 'error', 'info', 'debug'] as const).map((m) => jest.spyOn(console, m));
    const { auth, server } = await signedIn();
    server.failing['GET /api/account/export'] = 500;
    const error = await auth.exportData().catch((e) => e);
    expect(`${error.message} ${error.stack} ${JSON.stringify(error)}`).not.toMatch(/access-\d|refresh-\d/);
    expect(logs.flatMap((l) => l.mock.calls)).toEqual([]);
    jest.restoreAllMocks();
  });
});

describe('a code that was right while creating the account failed', () => {
  const VERIFY = 'POST /auth/v1/verify';

  async function failedCreate() {
    const ctx = fakeAuth();
    await ctx.auth.restore();
    ctx.server.failing[CREATE] = 503;
    expect(await code(ctx.auth.signIn(EMAIL, CODE))).toBe('server');
    ctx.server.failing = {};
    return ctx;
  }

  it('does not let any other code in', async () => {
    const { auth, store } = await failedCreate();
    expect(await code(auth.signIn(EMAIL, '000000'))).toBe('wrongCode');
    expect(auth.state().status).toBe('signedOut');
    expect(store.current()).toBeNull();
  });

  it.each([
    ['a new code is asked for', (auth: AuthService) => auth.requestCode(EMAIL)],
    ['another address is tried', (auth: AuthService) => code(auth.signIn('bo@example.se', '000000'))],
    ['the login is abandoned', async (auth: AuthService) => auth.abandonSignIn()],
  ])('is verified again after %s', async (_, leave) => {
    const { auth, server } = await failedCreate();
    await leave(auth);
    const before = server.count(VERIFY);
    await auth.signIn(EMAIL, CODE);
    expect(server.count(VERIFY)).toBe(before + 1);
  });

  it('is forgotten after a few minutes', async () => {
    jest.useFakeTimers();
    try {
      const { auth, server } = fakeAuth();
      await auth.restore();
      server.failing[CREATE] = 503;
      const first = code(auth.signIn(EMAIL, CODE));
      await jest.advanceTimersByTimeAsync(50);
      expect(await first).toBe('server');
      server.failing = {};
      await jest.advanceTimersByTimeAsync(5 * 60_000);
      const second = auth.signIn(EMAIL, CODE);
      await jest.advanceTimersByTimeAsync(50);
      await second;
      expect(server.count(VERIFY)).toBe(2);
    } finally {
      jest.useRealTimers();
    }
  });

  it('does not sign in when the login is abandoned while on its way', async () => {
    const { auth, store } = fakeAuth();
    await auth.restore();
    const result = code(auth.signIn(EMAIL, CODE));
    auth.abandonSignIn();
    expect(await result).toBe('sessionEnded');
    expect(auth.state().status).toBe('signedOut');
    expect(store.current()).toBeNull();
  });
});

describe('what signs the user out', () => {
  it.each([
    [403, '<html>Blocked by the proxy</html>'],
    [401, '{"message":"Invalid API key"}'],
    [400, '{"code":400,"error_code":"validation_failed"}'],
  ])('is not a %s about something else: %s', async (status, body) => {
    const { auth, server, store } = await signedIn(refreshAnswers(status, body));
    server.expireAccessTokens();
    expect(await code(auth.exportData())).toBe('server');
    expect(auth.state().status).toBe('signedIn');
    expect(store.current()).not.toBeNull();
  });

  it.each([
    [400, '{"code":400,"error_code":"refresh_token_already_used"}'],
    [403, '{"error_code":"session_not_found"}'],
    [400, '{"error":"invalid_grant","error_description":"Invalid Refresh Token"}'],
  ])('is a %s that names the refresh token: %s', async (status, body) => {
    const { auth, server } = await signedIn(refreshAnswers(status, body));
    server.expireAccessTokens();
    expect(await code(auth.exportData())).toBe('sessionEnded');
    expect(auth.state().status).toBe('signedOut');
  });

  it('keeps saying why after the app is drawn again', async () => {
    const { auth, server } = await signedIn();
    server.deleteAccountElsewhere(EMAIL);
    await code(auth.exportData());
    await auth.restore();
    expect(auth.state()).toEqual({ status: 'signedOut', notice: 'accountGone' });
  });
});

/** A server whose refresh is turned away with this reply. */
function refreshAnswers(status: number, body: string) {
  const server = fakeServer();
  const real = server.fetch;
  server.fetch = (async (input: string, init: RequestInit) =>
    input.includes('grant_type=refresh_token')
      ? { ok: false, status, text: async () => body }
      : real(input, init)) as unknown as typeof fetch;
  return server;
}

describe('addresses and keys', () => {
  const url = 'https://x.supabase.co';
  const key = 'sb_publishable_x';

  it.each([
    'http://localhost:8000',
    'http://127.0.0.1:8000',
    'http://10.0.0.5',
    'http://172.20.1.1:8000',
    'http://192.168.1.2:8000',
    'https://api.example.se',
  ])('allows %s', (api) => {
    expect(parseAuthConfig(url, key, api)).not.toBeNull();
  });

  it.each([
    'http://api.example.se',
    'http://8.8.8.8',
    'http://172.32.0.1',
    'http://192.168.1.2.example.se',
    'http://10.0.0.1@example.se',
    'ftp://192.168.1.2',
    'api.example.se',
  ])('refuses %s, as API and as Supabase address', (address) => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    expect(parseAuthConfig(url, key, address)).toBeNull();
    expect(parseAuthConfig(address, key, url)).toBeNull();
    jest.restoreAllMocks();
  });

  it('warns about a secret key by the name of the setting, without its value', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    expect(parseAuthConfig(url, 'sb_secret_abc123', url)).toBeNull();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY'));
    expect(JSON.stringify(warn.mock.calls)).not.toContain('abc123');
    jest.restoreAllMocks();
  });
});

describe('another address, and a delete that was on its way', () => {
  it('starts the next address from nothing, once it is verified', async () => {
    const { auth } = await signedIn();
    const signedOut: string[] = [];
    auth.subscribe(() => signedOut.push(auth.state().status));
    // A wrong code changes nothing.
    expect(await code(auth.signIn('bo@example.se', '000000'))).toBe('wrongCode');
    expect(signedOut).toEqual([]);
    await auth.signIn('bo@example.se', CODE);
    // Passes through signed out, which is what clears the phone.
    expect(signedOut).toEqual(['signedOut', 'signedIn']);
    expect(auth.state()).toEqual({ status: 'signedIn', email: 'bo@example.se' });
  });

  it('keeps the same address as it is, whatever its case', async () => {
    const { auth } = await signedIn();
    const seen: string[] = [];
    auth.subscribe(() => seen.push(auth.state().status));
    await auth.signIn(EMAIL.toUpperCase(), CODE);
    expect(seen).not.toContain('signedOut');
  });

  it('finishes a delete although the user signs out meanwhile, and says so', async () => {
    const { auth, server } = await signedIn();
    let release!: () => void;
    server.holding['DELETE /api/account'] = new Promise((resolve) => (release = resolve));
    const deleting = code(auth.deleteAccount(CODE));
    await new Promise((resolve) => setTimeout(resolve, 10));
    await auth.signOut();
    release();
    expect(await deleting).toBe('no error');
    expect(server.accounts).not.toContain(EMAIL);
    expect(auth.state()).toEqual({ status: 'signedOut' });
  });

  it('leaves a new login alone when an old delete finishes', async () => {
    const { auth, server } = await signedIn();
    let release!: () => void;
    server.holding['DELETE /api/account'] = new Promise((resolve) => (release = resolve));
    const deleting = code(auth.deleteAccount(CODE));
    await new Promise((resolve) => setTimeout(resolve, 10));
    await auth.signOut();
    await auth.signIn('bo@example.se', CODE);
    release();
    await deleting;
    expect(auth.state()).toEqual({ status: 'signedIn', email: 'bo@example.se' });
  });
});
