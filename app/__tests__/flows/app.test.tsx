import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';
import App from '../../App';
import { createTestServices } from '../../src/testing/testServices';

// End-to-end flows through real navigation, views and view models, backed by
// isolated zero-latency mock services.

jest.setTimeout(20000);

beforeEach(() => {
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

async function renderApp(seed = {}) {
  const ctx = createTestServices(seed);
  await render(<App services={ctx.services} />);
  return ctx;
}

it('onboards a new user and lands on Idag with suggestions', async () => {
  const { services } = await renderApp({ onboarded: false });
  expect(await screen.findByText('Steg 1 av 7')).toBeTruthy();

  await fireEvent.press(screen.getByText('Indiskt'));
  for (let i = 0; i < 6; i++) await fireEvent.press(screen.getByText('Nästa'));
  expect(screen.getByText('Hur tar du dig till butiken? (välj flera)')).toBeTruthy();
  await fireEvent.press(screen.getByText('Cykel'));
  await fireEvent.press(screen.getByText('Klart!'));

  expect(await screen.findAllByText('Idag')).not.toHaveLength(0);
  expect(await screen.findAllByText('Visa recept')).not.toHaveLength(0);
  expect(await services.profile.isOnboarded()).toBe(true);
  expect((await services.profile.getProfile()).user.transportModes).toEqual(['cykel', 'kollektivtrafik']);
});

it('opens a recipe from a suggestion and adds it to the shopping list', async () => {
  const { services } = await renderApp({ onboarded: true });
  const buttons = await screen.findAllByText('Visa recept');
  await fireEvent.press(buttons[0]);
  expect(await screen.findByText('Ingredienser')).toBeTruthy();

  await fireEvent.press(screen.getByText('Lägg till i inköpslista'));
  await waitFor(() => expect(Alert.alert).toHaveBeenCalled());
  expect((await services.shoppingList.get()).items.length).toBeGreaterThan(0);
});

it('adds a pantry item and shows it in Skafferi', async () => {
  await renderApp({ onboarded: true, pantry: [] });
  await fireEvent.press(await screen.findByText('Skafferi'));
  expect(await screen.findByText('Skafferiet är tomt. Lägg till din första vara!')).toBeTruthy();

  await fireEvent.press(screen.getByLabelText('Lägg till vara'));
  await fireEvent.changeText(await screen.findByPlaceholderText('t.ex. Mjölk 3%'), 'Gurka');
  await fireEvent.press(screen.getByText('Spara vara'));

  expect(await screen.findByText('Gurka')).toBeTruthy();
});

it('warns instead of saving a pantry item without a name', async () => {
  await renderApp({ onboarded: true });
  await fireEvent.press(await screen.findByText('Skafferi'));
  await fireEvent.press(await screen.findByLabelText('Lägg till vara'));
  await fireEvent.press(await screen.findByText('Spara vara'));
  await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith('Namn saknas', 'Ange ett namn på varan.'));
});

it('shows stores sorted for the transport mode', async () => {
  await renderApp({ onboarded: true });
  await fireEvent.press(await screen.findByText('Butiker'));
  expect(await screen.findByText('Sorterat efter restid med kollektivtrafik')).toBeTruthy();
});

it('re-sorts stores after adding a second transport mode in the profile', async () => {
  await renderApp({ onboarded: true });
  await fireEvent.press(await screen.findByText('Butiker'));
  expect(await screen.findByText('Sorterat efter restid med kollektivtrafik')).toBeTruthy();

  await fireEvent.press(screen.getByText('Profil'));
  await fireEvent.press(await screen.findByText('Cykel'));
  await fireEvent.press(screen.getByText('Spara'));
  await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith('Sparat', 'Dina inställningar har sparats.'));

  await fireEvent.press(screen.getByText('Butiker'));
  expect(await screen.findByText('Sorterat efter restid med cykel eller med kollektivtrafik')).toBeTruthy();
});
