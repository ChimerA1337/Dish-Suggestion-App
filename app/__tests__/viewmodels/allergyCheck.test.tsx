import { act, renderHook, waitFor } from '@testing-library/react-native';
import React from 'react';
import { DEMO_PREFERENCES } from '../../src/data/mock/mockData';
import { ServicesProvider } from '../../src/di/ServicesContext';
import { createTestServices } from '../../src/testing/testServices';
import { useIdagViewModel, useRecipeListViewModel, useRecipeViewModel } from '../../src/viewmodels';

// No recipe may be shown as if it were fine before the allergies are known.

function setup() {
  const { services } = createTestServices({ preferences: { ...DEMO_PREFERENCES, allergies: ['Gluten'] } });
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <ServicesProvider services={services}>{children}</ServicesProvider>
  );
  return { services, wrapper };
}

// `any`: the three view models share only the fields read here.
const screens: [string, () => any, (vm: any) => number][] = [
  ['the recipe', () => useRecipeViewModel('r-pannkakor'), (vm: any) => (vm.recipe ? 1 : 0)],
  ['the recipe list', () => useRecipeListViewModel(), (vm: any) => vm.items.length],
  ['Idag', () => useIdagViewModel(), (vm: any) => vm.suggestions.length],
];

describe.each(screens)('%s', (_, useViewModel, shown) => {
  it('shows nothing while the preferences are slow', async () => {
    const { services, wrapper } = setup();
    const real = await services.profile.getProfile();
    let answer = () => {};
    jest.spyOn(services.profile, 'getProfile').mockReturnValue(
      new Promise((resolve) => {
        answer = () => resolve(real);
      }),
    );
    const { result } = await renderHook(useViewModel, { wrapper });
    await act(async () => new Promise((r) => setTimeout(r, 20)));
    expect(shown(result.current)).toBe(0);
    expect(result.current).toMatchObject({ loading: true, checkFailed: false });

    await act(async () => answer());
    await waitFor(() => expect(shown(result.current)).toBeGreaterThan(0));
  });

  it('says so when they cannot be loaded, and can try again', async () => {
    const { services, wrapper } = setup();
    jest.spyOn(services.profile, 'getProfile').mockRejectedValueOnce(new Error('offline'));
    const { result } = await renderHook(useViewModel, { wrapper });
    await waitFor(() => expect(result.current.checkFailed).toBe(true));
    expect(shown(result.current)).toBe(0);

    await act(async () => result.current.reload());
    await waitFor(() => expect(shown(result.current)).toBeGreaterThan(0));
    expect(result.current.checkFailed).toBe(false);
  });
});

describe.each(screens.slice(1))('%s, already open', (_, useViewModel, shown) => {
  it('hides what was checked against old preferences while new ones are saved', async () => {
    const { services, wrapper } = setup();
    const { result } = await renderHook(useViewModel, { wrapper });
    await waitFor(() => expect(shown(result.current)).toBeGreaterThan(0));

    let saving!: Promise<void>;
    await act(async () => {
      saving = services.profile.saveProfile({ allergies: ['Ägg'] });
      expect(services.profile.isSaving()).toBe(true);
    });
    await act(async () => saving);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(shown(result.current)).toBeGreaterThan(0);
  });

  it('does not keep the old list when the new check fails', async () => {
    const { services, wrapper } = setup();
    const { result } = await renderHook(useViewModel, { wrapper });
    await waitFor(() => expect(shown(result.current)).toBeGreaterThan(0));

    jest.spyOn(services.profile, 'getProfile').mockRejectedValue(new Error('offline'));
    await act(async () => result.current.reload());
    await waitFor(() => expect(result.current.checkFailed).toBe(true));
    expect(shown(result.current)).toBe(0);
  });
});
