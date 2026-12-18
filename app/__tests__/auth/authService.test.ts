import { parseAuthConfig } from '../../src/data/http/authConfig';
import { CODE, fakeAuth } from './fakeServer';

const EMAIL = 'anna@example.se';
const REFRESH = 'POST /auth/v1/token?grant_type=refresh_token';
const CREATE = 'POST /api/account';

async function signedIn() {
  const ctx = fakeAuth();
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
