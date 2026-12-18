import cases from '../../../matching/tests/restriction_cases.json';
import { DEMO_PREFERENCES, RECIPES } from '../../src/data/mock/mockData';
import rules from '../../src/models/restrictionRules.json';
import { violatesRestrictions } from '../../src/models/scoring';
import { Preference, Recipe } from '../../src/models/types';
import { violationText } from '../../src/i18n/format';
import { MESSAGES } from '../../src/i18n/messages';
import { isUnrecognised, restrictionViolations } from '../../src/models/violations';

// The same cases run against both Python scorers.

const recipeWith = (ingredient: string, dietary: string[] = []): Recipe => ({
  ...RECIPES[0],
  dietary,
  ingredients: [{ name: ingredient, amount: 1, unit: 'st', estimatedPriceSek: 1 }],
});
const prefs = (over: Partial<Preference>): Preference => ({ ...DEMO_PREFERENCES, ...over });

it('agrees with every case in matching/tests/restriction_cases.json', () => {
  const failures = cases
    .filter(({ kind, restriction, ingredient, excluded }) => {
      const chosen = prefs(kind === 'allergy' ? { allergies: [restriction] } : { dietary: [restriction] });
      return violatesRestrictions(recipeWith(ingredient), chosen) !== excluded;
    })
    .map((c) => `${c.kind} ${c.restriction} / ${c.ingredient}: expected excluded=${c.excluded}`);
  expect(cases.length).toBeGreaterThan(0);
  expect(failures).toEqual([]);
});

it('excludes everything for an allergy it does not know', () => {
  const allergic = prefs({ allergies: ['Selleri'] });
  expect(violatesRestrictions(recipeWith('Rotselleri'), allergic)).toBe(true);
  expect(violatesRestrictions(recipeWith('Potatis'), allergic)).toBe(true);
});

it('applies every allergy, not only the first', () => {
  const wrong = ['Mjölk', 'Äggula', 'Räkor'].filter(
    (name) =>
      !violatesRestrictions(recipeWith(name), prefs({ allergies: ['Laktos', 'Ägg', 'Skaldjur'] })) ||
      !violatesRestrictions(recipeWith(name), prefs({ allergies: ['Skaldjur', 'Ägg', 'Laktos'] })),
  );
  expect(wrong).toEqual([]);
});

it('knows every demo ingredient, or the recipe would vanish for everyone with a restriction', () => {
  const known = new Set(Object.values(rules.ingredients).flat());
  const names = RECIPES.flatMap((r) => r.ingredients.map((i) => i.name));
  expect(names.filter((name) => !known.has(name.toLowerCase()))).toEqual([]);
});

it.each([
  ['Gluten', 'Vetemjöl', false],
  ['Gluten', 'Potatis', false],
  ['Gluten', 'Kryptonit', true],
  ['Gluten', '', true],
  // Depends on the brand.
  ['Gluten', 'Falukorv', true],
  ['Vegetariskt', 'Falukorv', false],
  // Only a trace warning.
  ['Ägg', 'Spaghetti', true],
  ['Veganskt', 'Pannkaksmix', true],
  ['Inget särskilt', 'Kryptonit', false],
  ['Selleri', 'Potatis', true],
])('isUnrecognised(%s, %s) is %s', (restriction, ingredient, expected) => {
  expect(isUnrecognised(restriction, ingredient)).toBe(expected);
});

it('warns that dried pasta may contain egg, but keeps it vegan', () => {
  const chosen = prefs({ allergies: ['Ägg'], dietary: ['Veganskt'] });
  const texts = restrictionViolations(recipeWith('Spaghetti'), chosen).map((v) => violationText(MESSAGES.sv, v));
  expect(texts).toEqual(['Kan innehålla ägg']);
});

it('gives a diet without a rule no effect', () => {
  expect(violatesRestrictions(recipeWith('Köttfärs'), prefs({ dietary: ['Inget särskilt'] }))).toBe(false);
});

it('ignores what a recipe says about itself', () => {
  const vegan = prefs({ dietary: ['Veganskt'] });
  expect(violatesRestrictions(recipeWith('Parmesan', ['veganskt']), vegan)).toBe(true);
  expect(violatesRestrictions(recipeWith('Tomat'), vegan)).toBe(false);
});

it('tags the demo recipes truthfully', () => {
  const wrong = RECIPES.flatMap((recipe) =>
    recipe.dietary
      .filter((diet) => violatesRestrictions(recipe, prefs({ allergies: [], dietary: [diet] })))
      .map((diet) => `${recipe.title}: ${diet}`),
  );
  expect(wrong).toEqual([]);
});
