import { useCallback, useEffect, useState } from 'react';
import { useClaimOwner, useServices } from '../di/ServicesContext';
import { useAuthState } from './useAuthState';

export function useAppViewModel() {
  const { profile, auth, owner } = useServices();
  const claim = useClaimOwner();
  const session = useAuthState();
  // "Prova utan konto", until the next sign-in or sign-out.
  const [demoFlag, setDemo] = useState(false);
  // Trying the app has its own saved data; the choice must outlast the reload that gives it.
  const demo = demoFlag || owner === 'trial';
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
  const useDemo = useCallback(() => {
    if (claim) claim('trial');
    else setDemo(true);
  }, [claim]);

  return {
    ready: ready && !(session.configured && session.status === 'loading'),
    onboarded,
    markOnboarded,
    welcome,
    useDemo,
  };
}
