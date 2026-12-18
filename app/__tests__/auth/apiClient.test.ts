import { createApiClient } from '../../src/data/http/apiClient';
import { CODE, CONFIG, fakeAuth, fakeServer } from './fakeServer';

const EMAIL = 'anna@example.se';
const REFRESH = 'POST /auth/v1/token?grant_type=refresh_token';
const LIST = 'GET /api/things';

const code = (promise: Promise<unknown>) =>
  promise.then(
    () => 'no error',
    (e) => e.code,
  );

async function signedIn(server = fakeServer()) {
  const ctx = fakeAuth(server);
  await ctx.auth.restore();
  await ctx.auth.signIn(EMAIL, CODE);
  const api = createApiClient(CONFIG.apiUrl, ctx.auth.authorized, server.fetch);
  return { ...ctx, api };
}

/** A fake server where one route answers as the test says. */
function withRoute(route: string, answer: (init: RequestInit) => Promise<unknown>) {
  const server = fakeServer();
  const real = server.fetch;
  server.fetch = (async (input: string, init: RequestInit) => {
    if (`${init.method} ${input.replace(/^https?:\/\/[^/]+/, '')}` !== route) return real(input, init);
    server.calls.push(route);
    return answer(init);
  }) as unknown as typeof fetch;
  return server;
}

const reply = (status: number, body: string) => ({ ok: status < 300, status, text: async () => body });
const token = (init: RequestInit) => (init.headers as Record<string, string>).Authorization;

/** A reply that the test sends when it wants to. */
function held() {
  let send!: (value: unknown) => void;
  const wait = new Promise<unknown>((resolve) => (send = resolve));
  return { wait, send };
}
const tick = () => new Promise((resolve) => setTimeout(resolve, 5));

describe('a call that needs the login', () => {
  it('sends the access token and gives the answer', async () => {
    let sent = '';
    const { api } = await signedIn(
      withRoute(LIST, async (init) => {
        sent = token(init);
        return reply(200, '[1,2]');
      }),
    );
    expect(await api.get('/api/things')).toEqual([1, 2]);
    expect(sent).toMatch(/^Bearer access-/);
  });

  it('refreshes once after a 401, also for calls made at the same time', async () => {
    const server = withRoute(LIST, async (init) =>
      token(init) === 'Bearer access-1' ? reply(401, '{}') : reply(200, '[]'),
    );
    const { api } = await signedIn(server);
    expect(await Promise.all([api.get('/api/things'), api.get('/api/things')])).toEqual([[], []]);
    expect(server.count(REFRESH)).toBe(1);
    expect(server.count(LIST)).toBe(4);
  });

  it('gives up after one retry, without signing out', async () => {
    const server = withRoute(LIST, async () => reply(401, '{}'));
    const { api, auth } = await signedIn(server);
    expect(await code(api.get('/api/things'))).toBe('server');
    expect(server.count(LIST)).toBe(2);
    expect(auth.state().status).toBe('signedIn');
  });

  it('signs out when the refresh token is rejected', async () => {
    const server = withRoute(LIST, async () => reply(401, '{}'));
    const { api, auth, store } = await signedIn(server);
    server.revokeRefreshTokens();
    expect(await code(api.get('/api/things'))).toBe('sessionEnded');
    expect(auth.state()).toEqual({ status: 'signedOut', notice: 'sessionEnded' });
    expect(store.current()).toBeNull();
  });

  it('sends nothing twice and stays signed in when offline', async () => {
    const { api, auth, server } = await signedIn();
    server.offline = true;
    expect(await code(api.post('/api/things', {}))).toBe('network');
    expect(server.count('POST /api/things')).toBe(1);
    expect(auth.state().status).toBe('signedIn');
  });

  it.each([
    ['a server error', 500, '{"detail":"boom"}'],
    ['half a reply', 200, '[{"name":"Mjö'],
    ['an empty reply', 200, ''],
    ['a page instead of data', 200, '<html>Logga in på nätverket</html>'],
    ['an unknown address', 404, '{"detail":"Not Found"}'],
  ])('never takes %s as data', async (_, status, body) => {
    const { api, auth } = await signedIn(withRoute(LIST, async () => reply(status, body)));
    expect(await code(api.get('/api/things', 'things not found'))).toBe('server');
    expect(auth.state().status).toBe('signedIn');
  });

  it('gives null only for the named "nothing saved yet"', async () => {
    const { api } = await signedIn(withRoute(LIST, async () => reply(404, '{"detail":"things not found"}')));
    expect(await api.get('/api/things', 'things not found')).toBeNull();
    expect(await code(api.get('/api/things'))).toBe('server');
  });

  it('signs out when the account is gone', async () => {
    const { api, auth } = await signedIn(withRoute(LIST, async () => reply(404, '{"detail":"account not found"}')));
    expect(await code(api.get('/api/things'))).toBe('accountGone');
    expect(auth.state()).toEqual({ status: 'signedOut', notice: 'accountGone' });
  });

  it('accepts a reply without a body for a delete', async () => {
    const { api } = await signedIn(withRoute('DELETE /api/things/1', async () => reply(204, '')));
    await expect(api.delete('/api/things/1')).resolves.toBeUndefined();
  });

  it.each([
    ['no reply', () => new Promise<never>(() => {})],
    ['a body that never ends', async () => ({ ok: true, status: 200, text: () => new Promise(() => {}) })],
  ])('gives up after ten seconds on %s', async (_, answer) => {
    const { api } = await signedIn(withRoute(LIST, answer));
    jest.useFakeTimers();
    try {
      const result = code(api.get('/api/things'));
      await jest.advanceTimersByTimeAsync(10_000);
      expect(await result).toBe('network');
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('a reply that arrives after the login changed', () => {
  it.each([
    ['data', reply(200, '["gammal"]')],
    ['a 401', reply(401, '{}')],
    ['"account not found"', reply(404, '{"detail":"account not found"}')],
  ])('is thrown away after signing out: %s', async (_, late) => {
    const { wait, send } = held();
    const server = withRoute(LIST, () => wait);
    const { api, auth } = await signedIn(server);
    const result = code(api.get('/api/things'));
    await tick();
    await auth.signOut();
    send(late);
    expect(await result).toBe('sessionEnded');
    expect(server.count(LIST)).toBe(1);
    expect(auth.state()).toEqual({ status: 'signedOut' });
  });

  it('is not retried as, and does not sign out, the next user', async () => {
    const { wait, send } = held();
    const server = withRoute(LIST, () => wait);
    const { api, auth, store } = await signedIn(server);
    const result = code(api.get('/api/things'));
    await tick();
    await auth.signOut();
    await auth.signIn('bo@example.se', CODE);
    send(reply(404, '{"detail":"account not found"}'));
    expect(await result).toBe('sessionEnded');
    expect(server.count(LIST)).toBe(1);
    expect(auth.state()).toEqual({ status: 'signedIn', email: 'bo@example.se' });
    expect(store.current()?.email).toBe('bo@example.se');
  });
});
