import React, { createContext, ReactNode, useContext, useMemo } from 'react';
import { createMockRepositories } from '../data/mock/mockRepositories';
import { createServices } from '../services/createServices';
import { Services } from '../services/types';

const ServicesContext = createContext<Services | null>(null);

/** Default wiring for the app: in-memory mock data until the backend is connected. */
export function createDefaultServices(): Services {
  return createServices(createMockRepositories());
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
