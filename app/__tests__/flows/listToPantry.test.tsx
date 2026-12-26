import { act, fireEvent, renderHook, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { Alert } from 'react-native';
import { ServicesProvider } from '../../src/di/ServicesContext';
import { LanguageProvider } from '../../src/i18n';
import { en } from '../../src/i18n/en';
import { sv } from '../../src/i18n/sv';
import { SMART_DEFAULT_DAYS } from '../../src/models/pantry';
import { ShoppingListScreen } from '../../src/screens';
import { createTestServices, servicesWrapper } from '../../src/testing/testServices';
import { useShoppingListViewModel } from '../../src/viewmodels';
import { ThemeProvider } from '../../src/theme';
import { daysFromNow, formatDate } from '../../src/utils';

afterEach(() => jest.restoreAllMocks());

async function openList(language: 'sv' | 'en' = 'sv') {
  (globalThis as { mockPhoneLanguage?: string }).mockPhoneLanguage = language;
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const ctx = createTestServices({ onboarded: true, pantry: [], recipes: [] });
  for (const name of ['Mjölk', 'Surströmming', 'Smör']) await ctx.services.shoppingList.addByName(name);
  const items = (await ctx.services.shoppingList.get()).items;
  for (const item of items.filter((i) => i.name !== 'Smör')) await ctx.services.shoppingList.setChecked(item.id, true);
  const navigation = { navigate: jest.fn() } as unknown as React.ComponentProps<typeof ShoppingListScreen>['navigation'];
  await render(
    <ServicesProvider services={ctx.services}>
      <LanguageProvider>
        <ThemeProvider>
          <ShoppingListScreen navigation={navigation} />
        </ThemeProvider>
      </LanguageProvider>
    </ServicesProvider>,
  );
  return ctx;
}

it.each([
  ['sv', sv],
  ['en', en],
] as const)('shows the ticked items with suggested dates, and asks for what is unknown (%s)', async (language, t) => {
  const { services } = await openList(language);
  await fireEvent.press(await screen.findByText(t.moveToPantry));
  expect(screen.getByText(t.suggestedDate(formatDate(daysFromNow(SMART_DEFAULT_DAYS.mejeri), language)))).toBeTruthy();
  expect(screen.getByText(t.pantryChooseCategory)).toBeTruthy();
  // Not ticked: not here.
  expect(screen.queryByText('Smör')).toBeNull();
  // Nothing saved while a category is missing.
  expect(screen.getByRole('button', { name: t.saveToPantry(2) }).props.accessibilityState?.disabled).toBe(true);
  await fireEvent.press(screen.getByRole('button', { name: t.saveToPantry(2) }));
  expect(await services.pantry.list()).toEqual([]);
});

it('saves them, once, and only then takes them off the list', async () => {
  const { services } = await openList();
  await fireEvent.press(await screen.findByText(sv.moveToPantry));
  // The unknown one: the user chooses. Its row is the second one.
  await fireEvent.press(screen.getAllByText(sv.categories.skafferi)[1]);
  await fireEvent.press(screen.getByRole('button', { name: sv.saveToPantry(2) }));
  await waitFor(async () => expect(await services.pantry.list()).toHaveLength(2));
  const saved = await services.pantry.list();
  expect(saved.map((i) => i.name).sort()).toEqual(['Mjölk', 'Surströmming']);
  expect(saved.find((i) => i.name === 'Mjölk')).toMatchObject({
    category: 'mejeri',
    expiresAt: daysFromNow(SMART_DEFAULT_DAYS.mejeri),
  });
  expect(saved.find((i) => i.name === 'Surströmming')?.category).toBe('skafferi');
  expect((await services.shoppingList.get()).items.map((i) => i.name)).toEqual(['Smör']);
});

it('keeps on the list what could not be saved', async () => {
  const { services, repos } = await openList();
  const real = repos.pantry.add;
  let calls = 0;
  jest.spyOn(repos.pantry, 'add').mockImplementation(async (item) => {
    if (++calls === 2) throw new Error('offline');
    return real(item);
  });
  await fireEvent.press(await screen.findByText(sv.moveToPantry));
  await fireEvent.press(screen.getAllByText(sv.categories.skafferi)[1]);
  await fireEvent.press(screen.getByRole('button', { name: sv.saveToPantry(2) }));
  await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith(sv.moveToPantry, sv.pantrySaveFailed));
  expect((await services.pantry.list()).map((i) => i.name)).toEqual(['Mjölk']);
  expect((await services.shoppingList.get()).items.map((i) => i.name).sort()).toEqual(['Smör', 'Surströmming']);
  // Still there to try again, for the one left.
  expect(screen.getByRole('button', { name: sv.saveToPantry(1) })).toBeTruthy();
});

it('changes nothing when cancelled', async () => {
  const { services } = await openList();
  await fireEvent.press(await screen.findByText(sv.moveToPantry));
  await fireEvent.press(screen.getByText(sv.cancel));
  expect(await services.pantry.list()).toEqual([]);
  expect((await services.shoppingList.get()).items).toHaveLength(3);
  expect(await screen.findByText(sv.moveToPantry)).toBeTruthy();
});

it('adds nothing twice when saving is tapped twice', async () => {
  const { services } = createTestServices({ onboarded: true, pantry: [], recipes: [] });
  const added = await services.shoppingList.addByName('Mjölk');
  await services.shoppingList.setChecked(added.items[0].id, true);
  const { result } = await renderHook(() => useShoppingListViewModel(), { wrapper: servicesWrapper(services) });
  await waitFor(() => expect(result.current.hasChecked).toBe(true));
  await act(async () => result.current.startPantryReview());
  await act(async () => {
    await Promise.all([result.current.saveToPantry(), result.current.saveToPantry()]);
  });
  expect(await services.pantry.list()).toHaveLength(1);
  expect((await services.shoppingList.get()).items).toEqual([]);
});
