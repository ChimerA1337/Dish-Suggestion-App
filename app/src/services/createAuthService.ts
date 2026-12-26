import { AccountApi, Authorized, AuthApi, TokenStore } from '../data/repositories';
import { AuthError, Session } from '../models/auth';
import { AuthService, AuthState } from './types';

/** How long a verified code is remembered when creating the account failed. */
const PENDING_MS = 5 * 60_000;

export function createAuthService(auth: AuthApi, account: AccountApi, store: TokenStore): AuthService {
  let state: AuthState = { status: 'loading' };
  let accessToken: string | null = null;
  let refreshToken: string | null = null;
  // Rises when the user signs in or out, so that a slow answer cannot bring an old login back.
  let generation = 0;
  let refreshing: Promise<string> | null = null;
  // Verified, but the account is not created yet; a used code cannot be verified again. Only
  // the same address with the same code may use it, and only for a short while. The code is
  // kept in memory alone, is never logged, and goes when the session does.
  let pending: { email: string; code: string; session: Session; timer: ReturnType<typeof setTimeout> } | null = null;
  // Rises when a login attempt is given up, so that a slow answer cannot finish it.
  let attempt = 0;
  const listeners = new Set<() => void>();

  const set = (next: AuthState) => {
    state = next;
    listeners.forEach((listener) => listener());
  };

  function dropPending() {
    clearTimeout(pending?.timer);
    pending = null;
  }

  function abandonSignIn() {
    attempt++;
    dropPending();
  }

  async function keep(session: Session) {
    accessToken = session.accessToken;
    refreshToken = session.refreshToken;
    await store.set({ refreshToken: session.refreshToken, email: session.email });
  }

  async function forget(notice?: 'sessionEnded' | 'accountGone') {
    generation++;
    abandonSignIn();
    accessToken = refreshToken = null;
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
      // Only at start. Later calls must not replace why the user was signed out.
      if (state.status !== 'loading') return;
      const login = await store.get();
      refreshToken = login?.refreshToken ?? null;
      set(login ? { status: 'signedIn', email: login.email } : { status: 'signedOut' });
      // Finds out early about a revoked login; offline changes nothing.
      if (login) refresh().catch(() => {});
    },
    async requestCode(email) {
      abandonSignIn();
      await auth.requestCode(email.trim());
    },
    abandonSignIn,
    async signIn(email, code) {
      const address = email.trim().toLowerCase();
      const typed = code.trim();
      if (pending && pending.email !== address) dropPending();
      const started = attempt;
      const stillWanted = () => {
        if (started !== attempt) throw new AuthError('sessionEnded');
      };
      const held = pending?.code === typed ? pending.session : null;
      const session = held ?? (await auth.verifyCode(email.trim(), typed));
      stillWanted();
      try {
        await account.create(session.accessToken);
      } catch (error) {
        if (!held && started === attempt) {
          dropPending();
          pending = { email: address, code: typed, session, timer: setTimeout(dropPending, PENDING_MS) };
        }
        throw error;
      }
      stillWanted();
      // Someone else's login: what the phone holds is not theirs. Signing out is what clears it.
      if (state.status === 'signedIn' && state.email?.toLowerCase() !== session.email.toLowerCase()) await forget();
      dropPending();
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
      // Once the server has deleted the account that is the answer, also if the user signed
      // out meanwhile: reporting "signed out" for a deleted account would be wrong.
      const deletedAt = generation;
      let deleted = false;
      try {
        await authorized(async (token) => {
          await account.delete(token);
          deleted = true;
        });
      } catch (error) {
        if (!deleted) throw error;
      }
      // Not if someone else has signed in since: that login is not ours to end.
      if (generation === deletedAt) await forget();
    },
  };
}
