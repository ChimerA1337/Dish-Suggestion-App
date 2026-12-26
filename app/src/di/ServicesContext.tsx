import React, { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAccountApi } from '../data/http/accountApi';
import { envAuthConfig } from '../data/http/authConfig';
import { secureTokenStore } from '../data/http/secureTokenStore';
import { createSupabaseAuth } from '../data/http/supabaseAuth';
import { createLocalStorage, KeyValueStore } from '../data/local/localStorage';
import { createMockRepositories, EMPTY_SEED, MockSeed } from '../data/mock/mockRepositories';
import { createAuthService } from '../services/createAuthService';
import { createServices } from '../services/createServices';
import { AuthService, Services, StorageStatus, StorageStatusSource } from '../services/types';

const ServicesContext = createContext<Services | null>(null);

/** Default wiring for the app: demo data saved on the phone until the backend is connected. */
export function createDefaultServices(): Services {
  const config = envAuthConfig();
  const auth =
    config && createAuthService(createSupabaseAuth(config), createAccountApi(config), secureTokenStore);
  return createPersistentServices(AsyncStorage, auth);
}

/** Services whose data is saved in `kv`, for the one who owns the phone's data. */
export function createPersistentServices(kv: KeyValueStore, auth: AuthService | null): Services {
  // Saved on the phone: a restart keeps the pantry, the list and the choices.
  const storage = createLocalStorage(kv);
  const device = storage.deviceData();
  let status: StorageStatus = 'ok';
  const listeners = new Set<() => void>();
  const storageStatus: StorageStatusSource = {
    get: () => status,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
  const repositoriesFor = (owner: string | null) =>
    createMockRepositories(owner === 'device' || owner === 'trial' ? undefined : EMPTY_SEED, {
      persist: {
        user: storage.openUserData(owner),
        device,
        onStatus(next) {
          // Only the newest session speaks for the phone.
          if (next === status) return;
          status = next;
          listeners.forEach((l) => l());
        },
      },
    });
  if (!auth) return { ...createServices(repositoriesFor('device')), storageStatus };
  // With a login, nobody owns the phone's data until someone signs in or tries the app.
  return createServices(
    repositoriesFor(null),
    { auth, storageStatus, repositoriesFor, clearStored: () => storage.clearUserData() },
    undefined,
    null,
  );
}

const ClaimContext = createContext<((owner: string) => void) | null>(null);

/** Starts using the saved data of an owner, e.g. 'trial' for "Prova utan konto". Null when it cannot change. */
export function useClaimOwner(): ((owner: string) => void) | null {
  return useContext(ClaimContext);
}

export function ServicesProvider({ services, children }: { services?: Services; children: ReactNode }) {
  const first = useMemo(() => services ?? createDefaultServices(), [services]);
  const [user, setUser] = useState({ services: first, number: 0 });

  const swap = useCallback((to: (current: Services) => Services | undefined) => {
    setUser((u) => {
      const next = to(u.services);
      return next && next !== u.services ? { services: next, number: u.number + 1 } : u;
    });
  }, []);
  const claim = useCallback(
    (owner: string) => swap((current) => (current.owner === owner ? current : current.forOwner?.(owner))),
    [swap],
  );

  // Someone else may use the phone next: every sign-out, asked for or not, starts over.
  // Whoever signs in gets their own saved data, never that of the one before.
  useEffect(() => {
    const { auth } = first;
    if (!auth) return;
    let before = auth.state().status;
    const enter = () => {
      const { status, email } = auth.state();
      if (status === 'signedIn' && email) claim(`account:${email.trim().toLowerCase()}`);
    };
    enter();
    return auth.subscribe(() => {
      const now = auth.state().status;
      if (before === 'signedIn' && now === 'signedOut') {
        swap((current) => current.forNextUser?.() ?? current);
      } else {
        enter();
      }
      before = now;
    });
  }, [first, claim, swap]);

  // The key throws away everything the screens held about the last user.
  return (
    <ClaimContext.Provider value={user.services.forOwner ? claim : null}>
      <ServicesContext.Provider key={user.number} value={user.services}>
        {children}
      </ServicesContext.Provider>
    </ClaimContext.Provider>
  );
}

/** The only way view models reach data. Throws if no ServicesProvider is mounted. */
export function useServices(): Services {
  const services = useContext(ServicesContext);
  if (!services) throw new Error('useServices must be used inside <ServicesProvider>');
  return services;
}
