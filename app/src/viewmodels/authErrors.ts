import type { TextKey } from '../i18n/messages';
import { AuthError, AuthErrorCode } from '../models/auth';

export const AUTH_ERROR_TEXT: Record<AuthErrorCode, TextKey> = {
  network: 'authNetwork',
  server: 'authServer',
  rateLimited: 'authRateLimited',
  wrongCode: 'authWrongCode',
  invalidEmail: 'authInvalidEmail',
  sessionEnded: 'authSessionEnded',
  accountGone: 'authAccountGone',
  emailTaken: 'authEmailTaken',
  recentLogin: 'authRecentLogin',
};

export const authErrorText = (error: unknown): TextKey =>
  AUTH_ERROR_TEXT[error instanceof AuthError ? error.code : 'server'];
