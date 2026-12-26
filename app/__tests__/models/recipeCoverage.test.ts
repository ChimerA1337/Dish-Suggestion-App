import { RECIPES } from '../../src/data/mock/mockData';
import moreRecipes from '../../src/data/mock/moreRecipes.json';
import { restrictionViolations } from '../../src/models/violations';
import { Preference } from '../../src/models/types';
import { DEMO_PREFERENCES } from '../../src/data/mock/mockData';

// How many recipes are left for people with an allergy or diet, with the app's own filter.
// Counted by the Creative reviewer with matching.restrictions: the numbers are the same.

const left = (allergies: string[], dietary: string[] = []) => {
  const prefs: Preference = { ...DEMO_PREFERENCES, allergies, dietary };
  return RECIPES.filter((r) => restrictionViolations(r, prefs).length === 0).length;
};

it('adds 25 recipes, with unique ids and their own English', () => {
  expect(moreRecipes).toHaveLength(25);
  expect(new Set(RECIPES.map((r) => r.id)).size).toBe(RECIPES.length);
  for (const r of RECIPES.slice(-25)) expect(r.translations?.en?.title).toBeTruthy();
});

it.each([
  [['Gluten'], [], 21],
  [['Laktos'], [], 20],
  [['Mjölk'], [], 20],
  [['Nötter'], [], 25],
  [['Ägg'], [], 19],
  [['Skaldjur'], [], 25],
  [[], ['Vegetariskt'], 17],
  [[], ['Veganskt'], 11],
  [['Ägg'], ['Vegetariskt'], 12],
  [['Gluten', 'Mjölk'], [], 18],
  [['Gluten'], ['Veganskt'], 10],
  [['Nötter'], ['Veganskt'], 11],
])('keeps at least the reviewed number of the 25 new recipes: %j %j', (allergies, dietary, newOnes) => {
  const ids = new Set(moreRecipes.map((r) => r.id));
  const count = RECIPES.filter(
    (r) => ids.has(r.id) && restrictionViolations(r, { ...DEMO_PREFERENCES, allergies, dietary }).length === 0,
  ).length;
  expect(count).toBe(newOnes);
  // And never fewer than 8 for one choice, or 4 for a combination, in all recipes.
  expect(left(allergies, dietary)).toBeGreaterThanOrEqual(allergies.length + dietary.length > 1 ? 4 : 8);
});
