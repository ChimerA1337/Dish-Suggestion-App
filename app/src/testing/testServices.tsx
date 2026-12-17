import React, { ReactNode } from 'react';
import { createMockRepositories, MockSeed } from '../data/mock/mockRepositories';
import { Repositories } from '../data/repositories';
import { ServicesProvider } from '../di/ServicesContext';
import { createServices } from '../services/createServices';
import { Services } from '../services/types';

/** Fresh, isolated, zero-latency services for tests. */
export function createTestServices(seed: MockSeed = {}): { repos: Repositories; services: Services } {
  const repos = createMockRepositories(seed, { latency: 0 });
  return { repos, services: createServices(repos) };
}

/** renderHook/render wrapper that provides the given services. */
export function servicesWrapper(services: Services) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <ServicesProvider services={services}>{children}</ServicesProvider>;
  };
}
