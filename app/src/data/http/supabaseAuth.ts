import { AuthError, AuthErrorCode, Session } from '../../models/auth';
import { AuthApi } from '../repositories';
import { AuthConfig } from './authConfig';
import { Fetch, jsonBody, request } from './request';

/** Supabase Auth over its REST API, with email codes. */
export function createSupabaseAuth(config: AuthConfig, fetcher: Fetch = fetch): AuthApi {
  async function post(path: string, body: object, rejected: AuthErrorCode, token?: string): Promise<any> {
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
    // Only an answer about what was sent may count as a rejection: a server error must
    // never sign anyone out.
    if ([400, 401, 403, 422].includes(response.status)) throw new AuthError(rejected);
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
      return session(await post('token?grant_type=refresh_token', { refresh_token: refreshToken }, 'sessionEnded'));
    },
    async logout(accessToken) {
      await post('logout?scope=local', {}, 'sessionEnded', accessToken);
    },
  };
}
