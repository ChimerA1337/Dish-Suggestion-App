import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';
import App from '../../App';
import { DEMO_PANTRY, DEMO_PREFERENCES, RECIPES, STORES } from '../../src/data/mock/mockData';
import { MockSeed } from '../../src/data/mock/mockRepositories';
import { en } from '../../src/i18n/en';
import { sv } from '../../src/i18n/sv';
import { createTestServices } from '../../src/testing/testServices';

jest.mock('expo-camera', () => ({
  CameraView: () => null,
  useCameraPermissions: () => [{ granted: true }, jest.fn()],
}));

jest.setTimeout(30000);

const phone = (languageCode: string) => {
  (globalThis as { mockPhoneLanguage?: string }).mockPhoneLanguage = languageCode;
};

beforeEach(() => {
  phone('en');
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

async function renderApp(seed: MockSeed = { onboarded: true }) {
  const ctx = createTestServices(seed);
  const view = await render(<App services={ctx.services} />);
  return { ...ctx, view };
}

it.each([
  ['sv', 'Idag'],
  ['en', 'Today'],
  ['de', 'Today'],
])('follows a phone set to %s', async (language, heading) => {
  phone(language);
  await renderApp();
  expect(await screen.findAllByText(heading)).not.toHaveLength(0);
});

it('lets the user override the phone and go back to it, keeping other choices', async () => {
  const { services } = await renderApp();
  await fireEvent.press(await screen.findByText('Profile'));
  await fireEvent.press(await screen.findByText('Indian'));

  await fireEvent.press(screen.getByText('Svenska'));
  expect(screen.getByText('Favoritkök')).toBeTruthy();
  expect(screen.getByText('Språk / Language')).toBeTruthy();
  expect(screen.getByText('English')).toBeTruthy();
  expect(await services.language.getPreference()).toBe('sv');

  // Theme's "Systemets" comes first, then the language one.
  await fireEvent.press(screen.getAllByText('Systemets')[1]);
  expect(screen.getByText('Favourite cuisines')).toBeTruthy();

  expect((await services.profile.getProfile()).preferences.cuisines).toContain('Indiskt');
});

it('onboards in English and stores the answers in Swedish', async () => {
  phone('sv');
  const { services } = await renderApp({ onboarded: false });
  await fireEvent.press(await screen.findByText('English'));
  expect(screen.getByText('Step 1 of 7')).toBeTruthy();
  await fireEvent.press(screen.getByText('Indian'));
  await fireEvent.press(screen.getByText('Next'));
  await fireEvent.press(screen.getByText('Next'));
  await fireEvent.press(screen.getByText('Gluten'));
  for (let i = 0; i < 4; i++) await fireEvent.press(screen.getByText('Next'));
  await fireEvent.press(screen.getByText('Done!'));

  expect(await screen.findAllByText('See recipe')).not.toHaveLength(0);
  const { preferences } = await services.profile.getProfile();
  expect(preferences.cuisines).toContain('Indiskt');
  expect(preferences.allergies).toEqual(['Gluten']);
});

it('excludes the same recipes in both languages', async () => {
  const preferences = { ...DEMO_PREFERENCES, allergies: ['Gluten'] };
  const suggested = async (language: 'sv' | 'en') => {
    phone(language);
    const { view } = await renderApp({ onboarded: true, preferences });
    await screen.findAllByText(language === 'sv' ? sv.seeRecipe : en.seeRecipe);
    const ids = RECIPES.filter((r) =>
      screen.queryByText(language === 'sv' ? r.title : r.translations!.en!.title),
    ).map((r) => r.id);
    await view.unmount();
    return ids;
  };
  const swedish = await suggested('sv');
  expect(swedish.length).toBeGreaterThan(0);
  expect(swedish.length).toBeLessThan(RECIPES.length);
  expect(await suggested('en')).toEqual(swedish);
});

it('translates every demo recipe completely', () => {
  for (const recipe of RECIPES) {
    const translation = recipe.translations?.en;
    expect(translation?.instructions).toHaveLength(recipe.instructions.length);
    expect(Object.keys(translation?.ingredients ?? {})).toEqual(recipe.ingredients.map((i) => i.name));
  }
});

// ---- No Swedish anywhere in the English app ----

type Node = { type: string; props: Record<string, unknown>; children: (Node | string)[] | null };

/** Every string a user can see or hear on screen. */
function shown(): string[] {
  const out: string[] = [];
  const walk = (node: Node | string) => {
    if (typeof node === 'string') return void out.push(node);
    for (const key of ['placeholder', 'accessibilityLabel', 'title']) {
      if (typeof node.props[key] === 'string') out.push(node.props[key] as string);
    }
    node.children?.forEach(walk);
  };
  [screen.toJSON() as unknown as Node | Node[]].flat().forEach(walk);
  return out;
}

const words = (text: string) => text.toLowerCase().match(/\p{L}+/gu) ?? [];

/** Every string in a message table or recipe, calling the message functions with sample values. */
function strings(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (typeof value === 'function') {
    // Message functions take numbers, names or transport modes: try each shape.
    const call = value as (...args: unknown[]) => unknown;
    return [[1, 1], [2, 2], [2, ['bil', 'gang', 'cykel']], [['bil', 'gang', 'kollektivtrafik']]].flatMap((args) => {
      try {
        return strings(call(...args));
      } catch {
        return [];
      }
    });
  }
  return value && typeof value === 'object' ? Object.values(value).flatMap(strings) : [];
}

// Names that stay Swedish on purpose: stores, addresses, foods and the language itself.
const KEPT = new Set(
  [
    ...STORES.flatMap((s) => [s.name, s.address]),
    'Södermalm, Stockholm',
    'falukorv lingonsylt',
    'Svenska',
    'Språk / Language',
  ].flatMap(words),
);

const swedishOnly = (() => {
  const english = new Set(
    [...strings(en), ...RECIPES.flatMap((r) => strings(r.translations)), ...DEMO_PANTRY.map((i) => i.nameEn)]
      .filter((s): s is string => typeof s === 'string')
      // Translations are keyed by Swedish names, but only their values are collected.
      .flatMap(words),
  );
  const swedish = [
    ...strings(sv),
    ...RECIPES.flatMap((r) => [r.title, r.description, ...r.instructions, ...r.ingredients.map((i) => i.name)]),
    ...DEMO_PANTRY.map((i) => i.name),
  ].flatMap(words);
  return new Set(swedish.filter((w) => !english.has(w) && !KEPT.has(w)));
})();

function expectEnglish() {
  const leaks = shown().filter((text) =>
    words(text).some((w) => swedishOnly.has(w) || (/[åäö]/.test(w) && !KEPT.has(w))),
  );
  expect(leaks).toEqual([]);
}

it('shows no Swedish on any onboarding step', async () => {
  await renderApp({ onboarded: false });
  await screen.findByText('Step 1 of 7');
  expectEnglish();
  for (let i = 0; i < 6; i++) {
    await fireEvent.press(screen.getByText('Next'));
    expectEnglish();
  }
});

it('shows no Swedish on any tab, pushed screen or alert', async () => {
  const preferences = { ...DEMO_PREFERENCES, allergies: ['Laktos'], dietary: ['Vegetariskt'] };
  await renderApp({ onboarded: true, preferences });
  await screen.findAllByText('See recipe');
  expectEnglish();

  await fireEvent.press(screen.getByText('Shops'));
  await screen.findByText('Sorted by travel time (public transport)');
  expectEnglish();

  await fireEvent.press(screen.getByText('Recipes'));
  await screen.findByText('All our recipes');
  expectEnglish();
  for (const recipe of RECIPES) {
    await fireEvent.press(screen.getByText(recipe.translations!.en!.title));
    await screen.findByText('Ingredients');
    expectEnglish();
    await fireEvent.press(screen.getByText('Add to shopping list'));
    await waitFor(() => expect(Alert.alert).toHaveBeenCalled());
    const [, , buttons] = jest.mocked(Alert.alert).mock.lastCall!;
    expect(buttons!.map((b) => b.text)).toEqual(['OK', 'View list']);
    await act(async () => buttons![0].onPress!());
    jest.mocked(Alert.alert).mockClear();
    await screen.findByText('All our recipes');
  }

  await fireEvent.press(screen.getByLabelText(/Open shopping list/));
  await screen.findByPlaceholderText(en.typeItem);
  expectEnglish();
  await fireEvent.press(screen.getAllByRole('checkbox')[0]);
  await fireEvent.press(screen.getAllByLabelText(/^Remove /)[0]);
  await screen.findByText('Undo');
  expectEnglish();
  await fireEvent.press(screen.getByText('Undo'));
  await fireEvent.press(screen.getByText('Clear ticked'));
  expectEnglish();
  // Empty the list to see the empty state, which leads back to the recipes.
  // The list is virtualised, so remove until no row is left rather than counting rows.
  while (screen.queryAllByLabelText(/^Remove /).length > 0) {
    const label = screen.getAllByLabelText(/^Remove /)[0].props.accessibilityLabel as string;
    await fireEvent.press(screen.getByLabelText(label));
    await waitFor(() => expect(screen.queryByLabelText(label)).toBeNull());
  }
  expectEnglish();
  await fireEvent.press(screen.getByText('Browse recipes'));

  await fireEvent.press(screen.getByText('Profile'));
  await screen.findByText('Theme');
  expectEnglish();

  await fireEvent.press(screen.getByText('Pantry'));
  await screen.findByText('Sorted by expiry date');
  expectEnglish();
  await fireEvent.press(screen.getByLabelText('Add item'));
  await screen.findByText('Save item');
  expectEnglish();
  await fireEvent.press(screen.getByText('Save item'));
  await fireEvent.press(screen.getByText('Scan barcode'));
  expectEnglish();
  await fireEvent.press(screen.getByText('Close'));
  await fireEvent.press(screen.getByText('Snap receipt'));
  expectEnglish();

  await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith('Name missing', 'Give the item a name.'));
  const alerts = jest.mocked(Alert.alert).mock.calls.flat().filter((a): a is string => typeof a === 'string');
  expect(alerts.filter((a) => words(a).some((w) => swedishOnly.has(w)))).toEqual([]);
});
