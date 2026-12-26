import React, { createContext, ReactNode, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAccountApi } from '../data/http/accountApi';
import { envAuthConfig } from '../data/http/authConfig';
import { secureTokenStore } from '../data/http/secureTokenStore';
import { createSupabaseAuth } from '../data/http/supabaseAuth';
import { createLocalStorage } from '../data/local/localStorage';
import { createMockRepositories, EMPTY_SEED, MockSeed } from '../data/mock/mockRepositories';
import { createAuthService } from '../services/createAuthService';
import { createServices } from '../services/createServices';
import { Services } from '../services/types';

const ServicesContext = createContext<Services | null>(null);

/** Default wiring for the app: demo data saved on the phone until the backend is connected. */
export function createDefaultServices(): Services {
  const config = envAuthConfig();
  const auth =
    config && createAuthService(createSupabaseAuth(config), createAccountApi(config), secureTokenStore);
  // Saved on the phone: a restart keeps the pantry, the list and the choices.
  const storage = createLocalStorage(AsyncStorage);
  const device = storage.deviceData();
  const persistentRepositories = (seed?: MockSeed, startOver = false) =>
    createMockRepositories(seed, { persist: { user: storage.openUserData(), device, startOver } });
  return createServices(
    persistentRepositories(),
    auth && { auth, emptyRepositories: () => persistentRepositories(EMPTY_SEED, true) },
  );
}

export function ServicesProvider({ services, children }: { services?: Services; children: ReactNode }) {
  const first = useMemo(() => services ?? createDefaultServices(), [services]);
  const [user, setUser] = useState({ services: first, number: 0 });

  // Someone else may use the phone next: every sign-out, asked for or not, starts over.
  useEffect(() => {
    const { auth } = first;
    if (!auth) return;
    let before = auth.state().status;
    return auth.subscribe(() => {
      const now = auth.state().status;
      if (before === 'signedIn' && now === 'signedOut') {
        setUser((u) => ({ services: u.services.forNextUser?.() ?? u.services, number: u.number + 1 }));
      }
      before = now;
    });
  }, [first]);

  // The key throws away everything the screens held about the last user.
  return (
    <ServicesContext.Provider key={user.number} value={user.services}>
      {children}
    </ServicesContext.Provider>
  );
}

/** The only way view models reach data. Throws if no ServicesProvider is mounted. */
export function useServices(): Services {
  const services = useContext(ServicesContext);
  if (!services) throw new Error('useServices must be used inside <ServicesProvider>');
  return services;
}
