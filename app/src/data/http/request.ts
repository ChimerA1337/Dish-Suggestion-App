import { AuthError } from '../../models/auth';

export type Fetch = typeof fetch;

const TIMEOUT_MS = 10_000;

/** `fetch` that reports "no answer" as one kind of error, without details that could leak. */
export async function request(fetcher: Fetch, url: string, init: RequestInit): Promise<Response> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    return await fetcher(url, { ...init, signal: abort.signal });
  } catch {
    throw new AuthError('network');
  } finally {
    clearTimeout(timer);
  }
}

export async function jsonBody(response: Response): Promise<any> {
  // `any`: callers check the few fields they read.
  try {
    return await response.json();
  } catch {
    return null;
  }
}
