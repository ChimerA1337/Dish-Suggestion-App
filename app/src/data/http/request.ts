import { AuthError } from '../../models/auth';

export type Fetch = typeof fetch;

export interface Answer {
  ok: boolean;
  status: number;
  /** The whole body. Empty for a reply without one. */
  body: string;
}

const TIMEOUT_MS = 10_000;

/**
 * `fetch` that reads the whole reply, and reports "no answer" as one kind of error, without
 * details that could leak. The time limit covers the body too: a reply that stops half way is
 * no answer.
 */
export async function request(fetcher: Fetch, url: string, init: RequestInit): Promise<Answer> {
  const abort = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  // Not left to `fetch` alone: not every implementation stops reading when aborted.
  const timedOut = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      abort.abort();
      reject(new Error('timeout'));
    }, TIMEOUT_MS);
  });
  const answer = async (): Promise<Answer> => {
    const response = await fetcher(url, { ...init, signal: abort.signal });
    return { ok: response.ok, status: response.status, body: await response.text() };
  };
  try {
    return await Promise.race([answer(), timedOut]);
  } catch {
    throw new AuthError('network');
  } finally {
    clearTimeout(timer);
  }
}

/** The body as JSON, or null when it is not. */
export function jsonBody(answer: Answer): any {
  // `any`: callers check the few fields they read.
  try {
    return JSON.parse(answer.body);
  } catch {
    return null;
  }
}
