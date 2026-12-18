import { DEMO_PANTRY, DEMO_PREFERENCES, PRODUCTS, RECIPES, STORES } from '../../src/data/mock/mockData';
import { rennetCheeses } from '../../src/models/rennet';
import { rankSuggestions } from '../../src/models/scoring';
import { Recipe } from '../../src/models/types';

const vegetarian = { ...DEMO_PREFERENCES, dietary: ['Vegetariskt'] };
const recipeWith = (...names: string[]): Recipe => ({
  ...RECIPES[0],
  ingredients: names.map((name) => ({ name, amount: 1, unit: 'st', estimatedPriceSek: 1 })),
});

it.each([
  ['Parmesan', ['Parmesan']],
  ['Riven parmesanost', ['Parmesan']],
  ['Parmigiano Reggiano', ['Parmigiano']],
  ['Grana Padano', ['Grana Padano']],
  ['Pecorino Romano', ['Pecorino']],
  ['Vegansk parmesan', []],
  ['Vegetarisk parmesan', []],
  ['Vegetarisk parmesan eller pecorino', ['Pecorino']],
  ['Mozzarella', []],
])('%s', (ingredient, expected) => {
  expect(rennetCheeses(recipeWith(ingredient), vegetarian)).toEqual(expected);
});

it('says nothing to someone who has not picked Vegetariskt', () => {
  expect(rennetCheeses(recipeWith('Parmesan'), DEMO_PREFERENCES)).toEqual([]);
});

it('keeps the recipe suggested and names the cheese on it', () => {
  const [suggestion] = rankSuggestions([recipeWith('Pecorino')], {
    pantry: DEMO_PANTRY,
    preferences: vegetarian,
    transportModes: ['bil'],
    stores: STORES,
    products: PRODUCTS,
  });
  expect(suggestion.rennetCheeses).toEqual(['Pecorino']);
});
