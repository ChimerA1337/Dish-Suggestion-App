import { Preference, Recipe } from './types';

// Cheeses that by their protected recipes are made with animal rennet. This is
// information for vegetarians, not a restriction: see violations.ts for those.
const CHEESES: [string, RegExp][] = [
  ['Parmesan', /parmesan/i],
  ['Parmigiano', /parmigian/i],
  ['Grana Padano', /grana[ -]?padano/i],
  ['Pecorino', /pecorino/i],
];
const SUBSTITUTE = /vegan|vegetari|\bvego|växtbasera/i;

/** The rennet cheeses a vegetarian would want to know the recipe contains. */
export function rennetCheeses(recipe: Recipe, prefs: Preference): string[] {
  if (!prefs.dietary.includes('Vegetariskt')) return [];
  // "vegetarisk parmesan eller pecorino" still names a real pecorino.
  const parts = recipe.ingredients
    .flatMap((i) => i.name.split(/,|\/|\s(?:och|eller)\s/i))
    .filter((part) => !SUBSTITUTE.test(part));
  return CHEESES.filter(([, pattern]) => parts.some((part) => pattern.test(part))).map(([name]) => name);
}
