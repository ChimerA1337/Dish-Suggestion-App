import React, { createContext, ReactNode, useContext, useMemo } from 'react';
import { createAccountApi } from '../data/http/accountApi';
import { envAuthConfig } from '../data/http/authConfig';
import { secureTokenStore } from '../data/http/secureTokenStore';
import { createSupabaseAuth } from '../data/http/supabaseAuth';
import { createMockRepositories } from '../data/mock/mockRepositories';
import { createAuthService } from '../services/createAuthService';
import { createServices } from '../services/createServices';
import { Services } from '../services/types';

const ServicesContext = createContext<Services | null>(null);

/** Default wiring for the app: in-memory mock data until the backend is connected. */
export function createDefaultServices(): Services {
  const config = envAuthConfig();
  const auth =
    config && createAuthService(createSupabaseAuth(config), createAccountApi(config), secureTokenStore);
  return createServices(createMockRepositories(), auth);
}

export function ServicesProvider({ services, children }: { services?: Services; children: ReactNode }) {
  const value = useMemo(() => services ?? createDefaultServices(), [services]);
  return <ServicesContext.Provider value={value}>{children}</ServicesContext.Provider>;
}

/** The only way view models reach data. Throws if no ServicesProvider is mounted. */
export function useServices(): Services {
  const services = useContext(ServicesContext);
  if (!services) throw new Error('useServices must be used inside <ServicesProvider>');
  return services;
}
