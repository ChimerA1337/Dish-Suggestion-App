import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert, ColorSchemeName, StyleSheet } from 'react-native';
import App from '../../App';
import { sv } from '../../src/i18n/sv';
import { DEMO_PREFERENCES, RECIPES } from '../../src/data/mock/mockData';
import { Recipe } from '../../src/models/types';
import { createTestServices } from '../../src/testing/testServices';
import { PALETTES } from '../../src/theme';

let mockSystemScheme: ColorSchemeName = 'light';
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: () => mockSystemScheme,
}));

// End-to-end flows through real navigation, views and view models, backed by
// isolated zero-latency mock services.

jest.setTimeout(20000);

beforeEach(() => {
  mockSystemScheme = 'light';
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
  expect(await screen.findByText(sv.pantryEmpty)).toBeTruthy();

  await fireEvent.press(screen.getByLabelText('Lägg till vara'));
  await fireEvent.changeText(await screen.findByPlaceholderText('t.ex. Mjölk 3%'), 'Surströmming');
  await fireEvent.press(screen.getByText('Spara vara'));
  await waitFor(() =>
    expect(Alert.alert).toHaveBeenCalledWith('Kategori saknas', 'Välj en kategori. Den bestämmer utgångsdatumet.'),
  );

  expect(screen.getByText(sv.chooseCategoryForDate)).toBeTruthy();
  await fireEvent.press(screen.getByText('Grönsaker'));
  await fireEvent.press(screen.getByText('Spara vara'));

  expect(await screen.findByText('Surströmming')).toBeTruthy();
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

  await fireEvent.press(screen.getByText('Butiker'));
  expect(await screen.findByText('Sorterat efter restid med cykel eller med kollektivtrafik')).toBeTruthy();
});

const titleColor = () => StyleSheet.flatten(screen.getByText('Tema').props.style).color;
const selected = (label: string) => screen.getAllByRole('button', { name: new RegExp(`${label}$`), selected: true })[0];

it('switches the colours from the Tema chips without losing other choices', async () => {
  const { services } = await renderApp({ onboarded: true });
  await fireEvent.press(await screen.findByText('Profil'));
  await screen.findByText('Tema');
  expect(selected('Som telefonen')).toBeTruthy();
  expect(titleColor()).toBe(PALETTES.light.text);
  await fireEvent.press(screen.getByText('Cykel'));

  await fireEvent.press(screen.getByText('Mörkt'));
  expect(titleColor()).toBe(PALETTES.dark.text);
  expect(selected('Mörkt')).toBeTruthy();

  await fireEvent.press(screen.getByText('Ljust'));
  expect(titleColor()).toBe(PALETTES.light.text);

  // The Cykel tap made before switching themes was stored at once, with no save button.
  expect(screen.queryByText('Spara')).toBeNull();
  await waitFor(async () =>
    expect((await services.profile.getProfile()).user.transportModes).toContain('cykel'),
  );
});

it('follows the device when the theme is Som telefonen', async () => {
  mockSystemScheme = 'dark';
  await renderApp({ onboarded: true });
  await fireEvent.press(await screen.findByText('Profil'));
  await screen.findByText('Tema');
  expect(titleColor()).toBe(PALETTES.dark.text);

  await fireEvent.press(screen.getByText('Ljust'));
  expect(titleColor()).toBe(PALETTES.light.text);

  await fireEvent.press(screen.getAllByText('Som telefonen')[0]);
  expect(titleColor()).toBe(PALETTES.dark.text);
});

it('never suggests a recipe with vetemjöl after onboarding with a gluten allergy', async () => {
  // Cheap and Swedish, so it would rank first if the filter let it through.
  const flour: Recipe = {
    ...RECIPES[0],
    id: 'r-redd',
    title: 'Redd soppa',
    ingredients: [{ name: 'Vetemjöl', amount: 1, unit: 'dl', estimatedPriceSek: 1 }],
  };
  const safe: Recipe = {
    ...flour,
    id: 'r-potatis',
    title: 'Kokt potatis',
    ingredients: [{ name: 'Potatis', amount: 1, unit: 'kg', estimatedPriceSek: 12 }],
  };
  await renderApp({ onboarded: false, recipes: [flour, safe] });
  await screen.findByText('Steg 1 av 7');
  await fireEvent.press(screen.getByText('Nästa'));
  await fireEvent.press(screen.getByText('Nästa'));
  expect(screen.getByText(sv.allergyNote)).toBeTruthy();
  await fireEvent.press(screen.getByText('Gluten'));
  for (let i = 0; i < 4; i++) await fireEvent.press(screen.getByText('Nästa'));
  await fireEvent.press(screen.getByText('Klart!'));

  expect(await screen.findByText('Kokt potatis')).toBeTruthy();
  expect(screen.queryByText('Redd soppa')).toBeNull();

  await fireEvent.press(screen.getByText('Visa recept'));
  expect(await screen.findByText('Ingredienser')).toBeTruthy();
  expect(await screen.findByText(sv.allergyNote)).toBeTruthy();
});

it('says why Idag is empty when no recipe passes the filter', async () => {
  await renderApp({
    onboarded: true,
    // An allergy the table does not know rules out every recipe. Real choices such as Gluten and
    // Veganskt leave 10 of the 32 recipes, so they cannot be used for an empty list.
    preferences: { ...DEMO_PREFERENCES, allergies: ['Soja'], dietary: ['Veganskt'] },
  });
  expect(await screen.findByText('Inga recept passar dina allergier och din kost')).toBeTruthy();
  expect(screen.getByText('Vi har inget recept som passar: Soja, Veganskt. Du kan ändra det i Profil.')).toBeTruthy();
});

it('lets a gluten allergy be added in Profil and marks the recipes it rules out', async () => {
  await renderApp({ onboarded: true });
  expect(await screen.findByText('Köttbullar med potatismos')).toBeTruthy();

  await fireEvent.press(screen.getByText('Profil'));
  await fireEvent.press(await screen.findByText('Gluten'));

  await fireEvent.press(screen.getByText('Idag'));
  await waitFor(() => expect(screen.queryByText('Köttbullar med potatismos')).toBeNull());

  await fireEvent.press(screen.getByText('Recept'));
  expect(await screen.findByText('Köttbullar med potatismos')).toBeTruthy();
  expect(await screen.findAllByText('Innehåller gluten')).not.toHaveLength(0);

  await fireEvent.press(screen.getByText('Köttbullar med potatismos'));
  expect(await screen.findByText('Innehåller gluten: Ströbröd')).toBeTruthy();
});

it('tells vegetarians about rennet without hiding or flagging the recipe', async () => {
  const pasta: Recipe = {
    ...RECIPES[0],
    id: 'r-pecorino',
    title: 'Cacio e pepe',
    ingredients: [{ name: 'Pecorino', amount: 100, unit: 'g', estimatedPriceSek: 30 }],
  };
  await renderApp({
    onboarded: true,
    recipes: [pasta],
    preferences: { ...DEMO_PREFERENCES, dietary: ['Vegetariskt'] },
  });
  expect(await screen.findByText('Pecorino innehåller löpe')).toBeTruthy();

  await fireEvent.press(screen.getByText('Visa recept'));
  await screen.findByText('Ingredienser');
  expect(await screen.findAllByText('Pecorino innehåller löpe')).not.toHaveLength(0);
  expect(screen.queryByText(/Inte vegetariskt/)).toBeNull();
});

it('keeps an allergy tapped in Profil and says so when the last cuisine is tapped', async () => {
  const { services } = await renderApp({
    onboarded: true,
    preferences: { ...DEMO_PREFERENCES, cuisines: ['Svenskt'] },
  });
  await fireEvent.press(await screen.findByText('Profil'));
  await fireEvent.press(await screen.findByText('Ägg'));
  await fireEvent.press(screen.getByText('Idag'));
  await fireEvent.press(screen.getByText('Profil'));
  await waitFor(async () => expect((await services.profile.getProfile()).preferences.allergies).toEqual(['Ägg']));
  expect(Alert.alert).not.toHaveBeenCalled();

  await fireEvent.press(screen.getByText('Svenskt'));
  await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith('Inte sparat', 'Välj minst ett kök'));
});

it('warns about a recipe without ingredients without an empty list', async () => {
  const empty: Recipe = { ...RECIPES[0], id: 'r-tom', title: 'Tom rätt', ingredients: [] };
  await renderApp({
    onboarded: true,
    recipes: [empty],
    preferences: { ...DEMO_PREFERENCES, allergies: ['Gluten'] },
  });
  await fireEvent.press(await screen.findByText('Recept'));
  await fireEvent.press(await screen.findByText('Tom rätt'));
  expect(await screen.findByText('Ingredienser')).toBeTruthy();
  expect(screen.getAllByText('Kan innehålla gluten').length).toBeGreaterThan(0);
  expect(screen.queryByText(/Kan innehålla gluten:/)).toBeNull();
});

it('offers Mjölk beside Laktos, says how they differ, and excludes lactose-free milk for it', async () => {
  const porridge: Recipe = {
    ...RECIPES[0],
    id: 'r-grot',
    title: 'Gröt',
    ingredients: [{ name: 'Laktosfri mjölk', amount: 3, unit: 'dl', estimatedPriceSek: 5 }],
  };
  const { services } = await renderApp({
    onboarded: true,
    recipes: [porridge],
    preferences: { ...DEMO_PREFERENCES, allergies: ['Laktos'] },
  });
  expect(await screen.findByText('Gröt')).toBeTruthy();
  await fireEvent.press(screen.getByText('Profil'));
  expect(await screen.findByText(sv.milkNote)).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Mjölk' }));
  await waitFor(async () =>
    expect((await services.profile.getProfile()).preferences.allergies).toContain('Mjölk'),
  );
  await fireEvent.press(screen.getByText('Idag'));
  await waitFor(() => expect(screen.queryByText('Gröt')).toBeNull());
});

it('says on Idag, Recept and the recipe that allergies could not be checked', async () => {
  const { services: broken } = createTestServices({ onboarded: true });
  const getProfile = jest.spyOn(broken.profile, 'getProfile').mockRejectedValue(new Error('offline'));
  await render(<App services={broken} />);
  expect(await screen.findByText(sv.allergyCheckFailed)).toBeTruthy();
  expect(screen.queryByText('Visa recept')).toBeNull();

  await fireEvent.press(screen.getByText('Recept'));
  await waitFor(() => expect(screen.getAllByText(sv.allergyCheckFailed).length).toBeGreaterThan(0));
  expect(screen.queryByText(RECIPES[0].title)).toBeNull();

  getProfile.mockRestore();
  await fireEvent.press(screen.getAllByText(sv.tryAgain).at(-1)!);
  await fireEvent.press(await screen.findByText(RECIPES[0].title));
  expect(await screen.findByText('Ingredienser')).toBeTruthy();
});

it('says the suggested date gives way to the package, and that 180 days means unopened', async () => {
  await renderApp({ onboarded: true });
  await fireEvent.press(await screen.findByText('Skafferi'));
  await fireEvent.press(await screen.findByLabelText('Lägg till vara'));
  await fireEvent.press(await screen.findByText('Grönsaker'));
  expect(screen.getByText(sv.dateIsSuggestion)).toBeTruthy();
  expect(screen.queryByText(sv.unopenedOnly(180))).toBeNull();
  await fireEvent.press(screen.getByText('Skafferi', { includeHiddenElements: false }));
  expect(screen.getByText(sv.unopenedOnly(180))).toBeTruthy();
});
