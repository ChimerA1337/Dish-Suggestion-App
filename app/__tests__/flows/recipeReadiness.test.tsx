import { fireEvent, render, screen } from '@testing-library/react-native';
import table from '../../../matching/ingredients.json';
import App from '../../App';
import { RECIPES } from '../../src/data/mock/recipes';
import { en } from '../../src/i18n/en';
import { sv } from '../../src/i18n/sv';
import { addToList } from '../../src/models/shoppingList';
import { Recipe } from '../../src/models/types';
import { createTestServices } from '../../src/testing/testServices';
import { formatSek } from '../../src/utils';

jest.setTimeout(30000);

type Entry = { name: string; aliases?: string[] };
const KNOWN = new Set((table as Entry[]).flatMap((e) => [e.name, ...(e.aliases ?? [])].map((n) => n.toLowerCase())));

describe('the recipes', () => {
  const ingredients = RECIPES.flatMap((r) => r.ingredients.map((i) => [r.id, i.name] as const));

  it.each(ingredients)('%s: "%s" is in the ingredient table', (_, name) => {
    expect(KNOWN.has(name.toLowerCase())).toBe(true);
  });

  it.each(RECIPES.map((r) => [r.id, r] as const))('%s has English for everything shown', (_, recipe) => {
    const english = recipe.translations?.en;
    expect(english?.title).toBeTruthy();
    expect(english?.description).toBeTruthy();
    expect(english?.instructions).toHaveLength(recipe.instructions.length);
    for (const { name } of recipe.ingredients) expect(english?.ingredients[name]?.name).toBeTruthy();
  });

  it('have unique ids and sensible prices', () => {
    expect(new Set(RECIPES.map((r) => r.id)).size).toBe(RECIPES.length);
    for (const { ingredients: list } of RECIPES) {
      for (const i of list) expect(i.estimatedPriceSek).toBeGreaterThanOrEqual(0);
    }
  });
});

async function openRecipe(recipe: Recipe, language: 'sv' | 'en' = 'sv') {
  (globalThis as { mockPhoneLanguage?: string }).mockPhoneLanguage = language;
  const { services } = createTestServices({ onboarded: true, recipes: [recipe] });
  await render(<App services={services} />);
  await fireEvent.press(await screen.findByText(language === 'sv' ? 'Recept' : 'Recipes'));
  await fireEvent.press(await screen.findByText(recipe.title));
  await screen.findByText(language === 'sv' ? sv.ingredients : en.ingredients);
}

const plain: Recipe = {
  ...RECIPES[0],
  id: 'r-utan',
  title: 'Utan näringsvärde',
  translations: undefined,
  ingredients: [{ name: 'Potatis', amount: 1, unit: 'kg', estimatedPriceSek: 12 }],
};

it('hides nutrition that is missing, and never shows zeros for it', async () => {
  const { nutrition: _, ...without } = plain;
  await openRecipe(without);
  expect(screen.queryByText(sv.nutrition)).toBeNull();
  expect(screen.queryByText(sv.kcal(0))).toBeNull();
});

it('shows nutrition that is known', async () => {
  await openRecipe({ ...plain, nutrition: { kcalPerServing: 500, proteinG: 20, carbsG: 50, fatG: 10 } });
  expect(screen.getByText(sv.nutrition)).toBeTruthy();
  expect(screen.getByText(sv.kcal(500))).toBeTruthy();
});

it.each([
  ['sv', sv],
  ['en', en],
] as const)('shows the price as a rough one (%s)', async (language, t) => {
  await openRecipe({ ...plain, servings: 2 }, language);
  expect(screen.getByText(t.approx(formatSek(6, language)))).toBeTruthy();
});

describe('the unit förp', () => {
  const add = (amount: number, unit = 'förp') => ({ name: 'Tortillabröd', amount, unit });
  const ids = () => 'id';

  it('is summed like any other unit, and not mixed with another', () => {
    const list = addToList(addToList([], [add(1)], ids), [add(2)], ids);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ amount: 3, unit: 'förp' });
    expect(addToList(list, [add(1, 'st')], ids)).toHaveLength(2);
  });

  it('is "pack" and "packs" in English, and unchanged in Swedish', () => {
    expect(en.units['förp']).toBe('pack');
    expect(en.counted('pack', 1)).toBe('pack');
    expect(en.counted('pack', 3)).toBe('packs');
    expect(sv.counted(sv.units['förp'], 3)).toBe('förp');
  });
});
