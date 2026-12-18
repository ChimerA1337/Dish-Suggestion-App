import { useCallback, useEffect, useState } from 'react';
import { useServices } from '../di/ServicesContext';
import { useAuthState } from './useAuthState';

export function useAppViewModel() {
  const { profile, auth } = useServices();
  const session = useAuthState();
  // "Prova utan konto", until the next sign-in or sign-out.
  const [demo, setDemo] = useState(false);
  const [ready, setReady] = useState(false);
  const [onboarded, setOnboarded] = useState(false);

  useEffect(() => {
    profile.isOnboarded().then((done) => {
      setOnboarded(done);
      setReady(true);
    });
  }, [profile]);

  const markOnboarded = useCallback(() => setOnboarded(true), []);

  useEffect(() => {
    auth?.restore().catch(() => {});
  }, [auth]);

  useEffect(() => {
    if (session.status === 'signedIn') setDemo(false);
  }, [session.status]);

  /** Only when login is configured; otherwise the app starts as it always has. */
  const welcome = session.configured && session.status === 'signedOut' && !demo;
  const useDemo = useCallback(() => setDemo(true), []);

  return {
    ready: ready && !(session.configured && session.status === 'loading'),
    onboarded,
    markOnboarded,
    welcome,
    useDemo,
  };
}
