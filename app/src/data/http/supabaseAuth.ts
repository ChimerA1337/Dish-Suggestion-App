import { AuthError, AuthErrorCode, Session } from '../../models/auth';
import { AuthApi } from '../repositories';
import { AuthConfig } from './authConfig';
import { Answer, Fetch, jsonBody, request } from './request';

// The auth server's words for "this refresh token will never work again".
const DEAD_TOKEN = [
  'refresh_token_not_found',
  'refresh_token_already_used',
  'session_not_found',
  'session_expired',
  'user_not_found',
  'user_banned',
];

// Only an answer about what was sent may count as a rejection: a server error must never
// sign anyone out.
const aboutWhatWasSent = (answer: Answer) => [400, 401, 403, 422].includes(answer.status);

// Signing out needs more: a proxy or a changed publishable key also answers 401 or 403.
function refreshTokenIsDead(answer: Answer): boolean {
  const body = jsonBody(answer);
  return (
    aboutWhatWasSent(answer) &&
    (DEAD_TOKEN.includes(body?.error_code ?? body?.code) || body?.error === 'invalid_grant')
  );
}

/** Supabase Auth over its REST API, with email codes. */
export function createSupabaseAuth(config: AuthConfig, fetcher: Fetch = fetch): AuthApi {
  async function post(
    path: string,
    body: object,
    rejected: AuthErrorCode,
    token?: string,
    isRejection = aboutWhatWasSent,
  ): Promise<any> {
    const response = await request(fetcher, `${config.supabaseUrl}/auth/v1/${path}`, {
      method: 'POST',
      headers: {
        apikey: config.publishableKey,
        'Content-Type': 'application/json',
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: JSON.stringify(body),
    });
    if (response.status === 429) throw new AuthError('rateLimited');
    if (isRejection(response)) throw new AuthError(rejected);
    if (!response.ok) throw new AuthError('server');
    return jsonBody(response);
  }

  const session = (data: any): Session => {
    if (!data?.access_token || !data.refresh_token || !data.user?.email) throw new AuthError('server');
    return { accessToken: data.access_token, refreshToken: data.refresh_token, email: data.user.email };
  };

  return {
    async requestCode(email) {
      await post('otp', { email, create_user: true }, 'invalidEmail');
    },
    async verifyCode(email, code) {
      return session(await post('verify', { type: 'email', email, token: code }, 'wrongCode'));
    },
    async refresh(refreshToken) {
      const body = { refresh_token: refreshToken };
      return session(
        await post('token?grant_type=refresh_token', body, 'sessionEnded', undefined, refreshTokenIsDead),
      );
    },
    async logout(accessToken) {
      await post('logout?scope=local', {}, 'sessionEnded', accessToken);
    },
  };
}
