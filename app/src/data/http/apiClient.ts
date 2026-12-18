import { AuthError } from '../../models/auth';
import { Authorized } from '../repositories';
import { Fetch, jsonBody, request } from './request';

/**
 * Calls to our own backend that need the login. For the HTTP repositories.
 *
 * Every method either gives the whole answer or throws `AuthError`: `network` (offline or
 * too slow), `server` (an error, or an answer that cannot be read), `sessionEnded` or
 * `accountGone`. A failure never looks like an empty list, so that allergies and diets that
 * could not be loaded are not taken as "none".
 */
export interface ApiClient {
  /** `missing`: the 404 detail that means "nothing saved yet"; it gives null. */
  get(path: string, missing?: string): Promise<unknown>;
  post(path: string, body: object): Promise<unknown>;
  put(path: string, body: object): Promise<unknown>;
  delete(path: string): Promise<void>;
}

export function createApiClient(apiUrl: string, authorized: Authorized, fetcher: Fetch = fetch): ApiClient {
  function call(method: string, path: string, body?: object, missing?: string): Promise<unknown> {
    // Only a 401 is tried again, by `authorized`: the server did nothing then. After no
    // answer it may have done it, so a POST must not be sent twice.
    return authorized(async (token) => {
      const answer = await request(fetcher, `${apiUrl}${path}`, {
        method,
        headers: { Authorization: `Bearer ${token}`, ...(body && { 'Content-Type': 'application/json' }) },
        body: body && JSON.stringify(body),
      });
      if (answer.status === 401) throw new AuthError('sessionEnded');
      if (answer.status === 404) {
        const detail = jsonBody(answer)?.detail;
        if (detail === 'account not found') throw new AuthError('accountGone');
        if (missing && detail === missing) return null;
      }
      if (!answer.ok) throw new AuthError('server');
      if (answer.status === 204) return undefined;
      const data = jsonBody(answer);
      if (data === null) throw new AuthError('server');
      return data;
    });
  }

  return {
    get: (path, missing) => call('GET', path, undefined, missing),
    post: (path, body) => call('POST', path, body),
    put: (path, body) => call('PUT', path, body),
    async delete(path) {
      await call('DELETE', path);
    },
  };
}
