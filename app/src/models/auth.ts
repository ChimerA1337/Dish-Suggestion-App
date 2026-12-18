/** Why a login or account call failed. Carries no server text, so no token can end up in it. */
export type AuthErrorCode =
  /** No answer: offline, or the address is wrong. */
  | 'network'
  /** The server answered but could not do it now. */
  | 'server'
  | 'rateLimited'
  | 'wrongCode'
  | 'invalidEmail'
  /** The login is no longer valid. */
  | 'sessionEnded'
  | 'accountGone'
  | 'emailTaken'
  | 'recentLogin';

export class AuthError extends Error {
  constructor(readonly code: AuthErrorCode) {
    super(code);
    this.name = 'AuthError';
  }
}

export interface Session {
  accessToken: string;
  refreshToken: string;
  email: string;
}

/** What is kept on the phone between starts. The access token stays in memory. */
export interface StoredLogin {
  refreshToken: string;
  email: string;
}
