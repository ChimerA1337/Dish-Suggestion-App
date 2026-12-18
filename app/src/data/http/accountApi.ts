import { AuthError, AuthErrorCode } from '../../models/auth';
import { AccountApi } from '../repositories';
import { AuthConfig } from './authConfig';
import { Fetch, jsonBody, request } from './request';

const ERRORS: Record<number, AuthErrorCode> = {
  401: 'sessionEnded',
  403: 'recentLogin',
  409: 'emailTaken',
  422: 'invalidEmail',
};

/** The routes in backend/app/routers/account.py. */
export function createAccountApi(config: AuthConfig, fetcher: Fetch = fetch): AccountApi {
  async function call(method: string, path: string, accessToken: string, body?: object): Promise<Response> {
    const response = await request(fetcher, `${config.apiUrl}/api/account${path}`, {
      method,
      headers: { Authorization: `Bearer ${accessToken}`, ...(body && { 'Content-Type': 'application/json' }) },
      body: body && JSON.stringify(body),
    });
    if (response.ok) return response;
    // Any other 404 is a wrong address, and must not look like a deleted account.
    if (response.status === 404 && (await jsonBody(response))?.detail === 'account not found') {
      throw new AuthError('accountGone');
    }
    throw new AuthError(ERRORS[response.status] ?? 'server');
  }

  return {
    async create(accessToken) {
      await call('POST', '', accessToken, { name: '' });
    },
    async export(accessToken) {
      return (await call('GET', '/export', accessToken)).text();
    },
    async delete(accessToken) {
      await call('DELETE', '', accessToken);
    },
  };
}
