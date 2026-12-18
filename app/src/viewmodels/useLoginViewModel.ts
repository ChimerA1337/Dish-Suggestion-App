import { useCallback, useEffect, useRef, useState } from 'react';
import { useServices } from '../di/ServicesContext';
import type { TextKey } from '../i18n/messages';
import { authErrorText } from './authErrors';

const EMAIL = /^\S+@\S+\.\S+$/;

/** Email first, then the code that was sent there. */
export function useLoginViewModel() {
  const { auth } = useServices();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<TextKey | null>(null);
  const running = useRef(false);

  // Leaving the screen gives up a half finished login.
  useEffect(() => () => auth?.abandonSignIn(), [auth]);

  /** One call at a time: a code can only be used once. */
  const run = useCallback(async (action: () => Promise<void>) => {
    if (running.current) return false;
    running.current = true;
    setBusy(true);
    setError(null);
    try {
      await action();
      return true;
    } catch (e) {
      setError(authErrorText(e));
      return false;
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, []);

  const sendCode = useCallback(async () => {
    if (!EMAIL.test(email.trim())) return setError('authInvalidEmail');
    await run(async () => {
      await auth!.requestCode(email);
      setCode('');
      setCodeSent(true);
    });
  }, [auth, email, run]);

  /** True when signed in. */
  const signIn = useCallback(async () => {
    if (!code.trim()) return false;
    return run(() => auth!.signIn(email, code));
  }, [auth, email, code, run]);

  const changeEmail = useCallback(() => {
    auth?.abandonSignIn();
    setCode('');
    setCodeSent(false);
    setError(null);
  }, [auth]);

  return { email, setEmail, code, setCode, codeSent, busy, error, sendCode, signIn, changeEmail };
}
