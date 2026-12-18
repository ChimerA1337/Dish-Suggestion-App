import { AccountApi, Authorized, AuthApi, TokenStore } from '../data/repositories';
import { AuthError, Session } from '../models/auth';
import { AuthService, AuthState } from './types';

export function createAuthService(auth: AuthApi, account: AccountApi, store: TokenStore): AuthService {
  let state: AuthState = { status: 'loading' };
  let accessToken: string | null = null;
  let refreshToken: string | null = null;
  // Rises when the user signs in or out, so that a slow answer cannot bring an old login back.
  let generation = 0;
  let refreshing: Promise<string> | null = null;
  // Verified, but the account is not created yet; a used code cannot be verified again.
  let pending: Session | null = null;
  const listeners = new Set<() => void>();

  const set = (next: AuthState) => {
    state = next;
    listeners.forEach((listener) => listener());
  };

  async function keep(session: Session) {
    accessToken = session.accessToken;
    refreshToken = session.refreshToken;
    await store.set({ refreshToken: session.refreshToken, email: session.email });
  }

  async function forget(notice?: 'sessionEnded' | 'accountGone') {
    generation++;
    accessToken = refreshToken = pending = null;
    refreshing = null;
    await store.clear();
    set({ status: 'signedOut', notice });
  }

  /** One refresh at a time: the server accepts each refresh token only once. */
  function refresh(): Promise<string> {
    if (refreshing) return refreshing;
    const started = generation;
    const run = async () => {
      if (!refreshToken) throw new AuthError('sessionEnded');
      try {
        const session = await auth.refresh(refreshToken);
        if (started !== generation) throw new AuthError('sessionEnded');
        await keep(session);
        return session.accessToken;
      } catch (error) {
        // Only a rejected token signs out. Offline or a server error is not a verdict.
        if (started === generation && error instanceof AuthError && error.code === 'sessionEnded') {
          await forget('sessionEnded');
        }
        throw error;
      }
    };
    const current: Promise<string> = run().finally(() => {
      if (refreshing === current) refreshing = null;
    });
    refreshing = current;
    return current;
  }

  /**
   * Runs a call that needs the login, refreshing the access token once if needed. An answer
   * that arrives after the user signed out, or signed in again, belongs to the old login: it
   * is thrown away, never retried with the new token, and never signs the new one out.
   */
  const authorized: Authorized = async (call) => {
    const started = generation;
    const sameLogin = () => {
      if (started !== generation) throw new AuthError('sessionEnded');
    };
    try {
      const used = accessToken ?? (await refresh());
      sameLogin();
      let result;
      try {
        result = await call(used);
      } catch (error) {
        sameLogin();
        if (!(error instanceof AuthError) || error.code !== 'sessionEnded') throw error;
        // Another call may have refreshed while this one was on its way.
        const next = accessToken && accessToken !== used ? accessToken : await refresh();
        sameLogin();
        result = await call(next);
      }
      sameLogin();
      return result;
    } catch (error) {
      if (started !== generation) throw new AuthError('sessionEnded');
      if (error instanceof AuthError) {
        // Never create the account again by itself: it was deleted on purpose.
        if (error.code === 'accountGone') await forget('accountGone');
        // The login is fine by Supabase but not by our server: that is the server's fault.
        if (error.code === 'sessionEnded' && state.status === 'signedIn') throw new AuthError('server');
      }
      throw error;
    }
  };

  return {
    state: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    async restore() {
      const login = await store.get();
      refreshToken = login?.refreshToken ?? null;
      set(login ? { status: 'signedIn', email: login.email } : { status: 'signedOut' });
      // Finds out early about a revoked login; offline changes nothing.
      if (login) refresh().catch(() => {});
    },
    requestCode: (email) => auth.requestCode(email.trim()),
    async signIn(email, code) {
      const address = email.trim();
      const session =
        pending?.email.toLowerCase() === address.toLowerCase() ? pending : await auth.verifyCode(address, code.trim());
      pending = session;
      await account.create(session.accessToken);
      pending = null;
      generation++;
      refreshing = null;
      await keep(session);
      set({ status: 'signedIn', email: session.email });
    },
    async signOut() {
      const token = accessToken;
      await forget();
      // Best effort: the phone has forgotten the login either way.
      if (token) await auth.logout(token).catch(() => {});
    },
    authorized,
    exportData: () => authorized((token) => account.export(token)),
    async deleteAccount(code) {
      if (state.status !== 'signedIn') throw new AuthError('sessionEnded');
      // Deleting needs a login made just now.
      const started = generation;
      const session = await auth.verifyCode(state.email!, code.trim());
      // Signed out meanwhile: the new tokens must not bring the login back.
      if (started !== generation) throw new AuthError('sessionEnded');
      await keep(session);
      await authorized((token) => account.delete(token));
      await forget();
    },
  };
}
