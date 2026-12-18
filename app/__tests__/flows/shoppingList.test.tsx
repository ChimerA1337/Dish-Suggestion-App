import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert, AlertButton } from 'react-native';
import App from '../../App';
import { RECIPES } from '../../src/data/mock/mockData';
import { MockSeed } from '../../src/data/mock/mockRepositories';
import { en } from '../../src/i18n/en';
import { sv } from '../../src/i18n/sv';
import { createTestServices } from '../../src/testing/testServices';

jest.setTimeout(30000);

beforeEach(() => {
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

async function renderApp(language: 'sv' | 'en', seed: MockSeed = { onboarded: true }) {
  (globalThis as { mockPhoneLanguage?: string }).mockPhoneLanguage = language;
  const ctx = createTestServices(seed);
  await render(<App services={ctx.services} />);
  return ctx;
}

/** Presses a button in the last alert shown. */
async function answerAlert(text: string) {
  await waitFor(() => expect(Alert.alert).toHaveBeenCalled());
  const buttons = jest.mocked(Alert.alert).mock.lastCall![2] as AlertButton[];
  await act(async () => buttons.find((b) => b.text === text)!.onPress?.());
}

const pancakes = RECIPES.find((r) => r.id === 'r-pannkakor')!;

it.each([
  ['sv', sv, pancakes.title],
  ['en', en, pancakes.translations!.en!.title],
] as const)('adds a recipe, ticks an item and clears it (%s)', async (language, t, title) => {
  const { services } = await renderApp(language);
  await fireEvent.press(await screen.findByText(t.tabs.Recept));
  await fireEvent.press(await screen.findByText(title));
  await fireEvent.press(await screen.findByText(t.addToList));
  await answerAlert(t.showList);

  expect(await screen.findAllByRole('checkbox')).toHaveLength(pancakes.ingredients.length);
  expect(screen.getAllByText(title).length).toBeGreaterThanOrEqual(pancakes.ingredients.length);
  expect(screen.queryByText(t.clearChecked)).toBeNull();

  await fireEvent.press(screen.getAllByRole('checkbox')[0]);
  await waitFor(() => expect(screen.getAllByRole('checkbox').at(-1)!.props.accessibilityState.checked).toBe(true));
  await fireEvent.press(screen.getByText(t.clearChecked));
  await waitFor(() => expect(screen.getAllByRole('checkbox')).toHaveLength(pancakes.ingredients.length - 1));
  expect((await services.shoppingList.get()).items).toHaveLength(pancakes.ingredients.length - 1);
});

it('starts empty, leads to Recept, and lets the user type, remove and undo', async () => {
  await renderApp('sv');
  await fireEvent.press(await screen.findByLabelText(sv.openList(0)));
  expect(await screen.findByText(sv.listEmpty)).toBeTruthy();

  await fireEvent.changeText(screen.getByPlaceholderText(sv.typeItem), 'Kaffe');
  await fireEvent.press(screen.getByText(sv.add));
  await fireEvent.press(await screen.findByLabelText(sv.removeItem('Kaffe')));
  expect(await screen.findByText(sv.removed('Kaffe'))).toBeTruthy();
  await fireEvent.press(screen.getByText(sv.undo));
  expect(await screen.findByText('Kaffe')).toBeTruthy();

  await fireEvent.press(screen.getByLabelText(sv.removeItem('Kaffe')));
  await fireEvent.press(await screen.findByText(sv.browseRecipes));
  expect(await screen.findByText(pancakes.title)).toBeTruthy();
});

it('counts the items on the cart button and shows merged amounts', async () => {
  const ctx = createTestServices({ onboarded: true });
  (globalThis as { mockPhoneLanguage?: string }).mockPhoneLanguage = 'en';
  await ctx.services.shoppingList.addRecipeIngredients(pancakes, pancakes.ingredients);
  await ctx.services.shoppingList.addRecipeIngredients(pancakes, pancakes.ingredients);
  await render(<App services={ctx.services} />);
  await fireEvent.press(await screen.findByLabelText(en.openList(pancakes.ingredients.length)));

  const eggs = pancakes.ingredients.find((i) => i.name === 'Ägg')!;
  expect(await screen.findByText(`${eggs.amount * 2} eggs`)).toBeTruthy();
});
