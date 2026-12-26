import { fireEvent, render, screen } from '@testing-library/react-native';
import App from '../../App';
import { createPersistentServices } from '../../src/di/ServicesContext';
import { sv } from '../../src/i18n/sv';
import { CODE, fakeAuth } from '../auth/fakeServer';

jest.setTimeout(30000);

const annas = JSON.stringify({
  version: 2,
  owner: 'account:anna@example.se',
  pantry: [],
  user: { id: 'u', name: 'Anna', householdSize: 2, transportModes: ['gang'], location: { address: 'x', lat: 59, lng: 18 }, createdAt: '2026-12-01' },
  preferences: { cuisines: [], dislikes: [], allergies: ['Nötter'], dietary: [], budgetPerMealSek: 60 },
  onboarded: true,
  shoppingList: { id: 'l', items: [{ id: 'i', name: 'Annas hemlighet', recipeIds: [], checked: false }], updatedAt: '2026-12-01T10:00:00Z' },
  idCounter: 1000,
});

function phoneWithAnnasData() {
  const data: Record<string, string> = { 'dish.userData': annas };
  const kv = {
    getItem: async (k: string) => data[k] ?? null,
    setItem: async (k: string, v: string) => void (data[k] = v),
    removeItem: async (k: string) => void delete data[k],
  };
  return { kv, data };
}

it('starts signed out with Anna\'s data on the phone: trying the app does not show it', async () => {
  const { kv, data } = phoneWithAnnasData();
  const ctx = fakeAuth();
  await render(<App services={createPersistentServices(kv, ctx.auth)} />);
  await fireEvent.press(await screen.findByText(sv.tryWithoutAccount));
  // The trial has its own data: onboarding is not skipped on someone else's answers.
  expect(await screen.findByText(sv.next)).toBeTruthy();
  expect(screen.queryByText('Annas hemlighet')).toBeNull();
  expect(data['dish.userData']).toContain('"owner":"trial"');
  expect(data['dish.userData']).not.toContain('Nötter');
});

it("starts signed out with Anna's data on the phone: Bo who logs in gets onboarding and none of it", async () => {
  const { kv, data } = phoneWithAnnasData();
  const ctx = fakeAuth();
  await render(<App services={createPersistentServices(kv, ctx.auth)} />);
  await fireEvent.changeText(await screen.findByPlaceholderText(sv.emailPlaceholder), 'bo@example.se');
  await fireEvent.press(screen.getByText(sv.sendCode));
  await fireEvent.changeText(await screen.findByPlaceholderText(sv.codePlaceholder), CODE);
  await fireEvent.press(screen.getAllByRole('button', { name: sv.logIn })[0]);
  expect(await screen.findByText(sv.next)).toBeTruthy();
  expect(data['dish.userData']).not.toContain('Nötter');
  expect(data['dish.userData']).not.toContain('Annas hemlighet');
});
