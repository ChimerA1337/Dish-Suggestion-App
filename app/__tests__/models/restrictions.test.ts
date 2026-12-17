import cases from '../../../matching/tests/restriction_cases.json';
import { DEMO_PREFERENCES, RECIPES } from '../../src/data/mock/mockData';
import { violatesRestrictions } from '../../src/models/scoring';
import { Preference, Recipe } from '../../src/models/types';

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

it('matches an allergy without a rule by ingredient name', () => {
  const allergic = prefs({ allergies: ['Selleri'] });
  expect(violatesRestrictions(recipeWith('Rotselleri'), allergic)).toBe(true);
  expect(violatesRestrictions(recipeWith('Morot'), allergic)).toBe(false);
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
