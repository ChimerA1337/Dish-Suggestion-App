import { useEffect, useState } from 'react';
import { useServices } from '../di/ServicesContext';
import { AuthState } from '../services/types';

const SIGNED_OUT: AuthState = { status: 'signedOut' };

/** Whether login exists at all, and who is signed in. */
export function useAuthState() {
  const { auth } = useServices();
  const [state, setState] = useState<AuthState>(() => auth?.state() ?? SIGNED_OUT);

  useEffect(() => {
    if (!auth) return;
    setState(auth.state());
    return auth.subscribe(() => setState(auth.state()));
  }, [auth]);

  return { configured: auth !== null, ...state };
}
