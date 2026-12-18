import { DEMO_PANTRY, DEMO_PREFERENCES, PRODUCTS, RECIPES, STORES } from '../../src/data/mock/mockData';
import {
  ingredientMatchesPantry,
  pickBestStore,
  rankSuggestions,
  ScoringContext,
  violatesRestrictions,
} from '../../src/models/scoring';
import { recipeCostPerServingSek, recipeTotalCostSek } from '../../src/models/recipe';
import { fastestTravel, toggleTransportMode } from '../../src/models/transport';
import { sortByExpiry } from '../../src/models/pantry';
import { en } from '../../src/i18n/en';
import { sv } from '../../src/i18n/sv';
import { PantryItem, Preference } from '../../src/models/types';
import { daysFromNow } from '../../src/utils';

const ctx = (prefs: Partial<Preference> = {}, pantry: PantryItem[] = DEMO_PANTRY): ScoringContext => ({
  pantry,
  preferences: { ...DEMO_PREFERENCES, ...prefs },
  transportModes: ['kollektivtrafik'],
  stores: STORES,
  products: PRODUCTS,
});

const item = (name: string, days: number): PantryItem => ({
  id: name,
  name,
  quantity: 1,
  unit: 'st',
  category: 'övrigt',
  expiresAt: daysFromNow(days),
  addedAt: daysFromNow(0),
});

describe('ingredientMatchesPantry', () => {
  it('matches across diacritics and aliases', () => {
    expect(ingredientMatchesPantry('Köttfärs', item('Köttfärs', 2))).toBe(true);
    expect(ingredientMatchesPantry('Laxfilé', item('Lax', 2))).toBe(true);
    expect(ingredientMatchesPantry('Spaghetti', item('Penne', 2))).toBe(true);
    expect(ingredientMatchesPantry('Vitlök', item('Mjölk 3%', 2))).toBe(false);
  });

  it.each([
    ['Spaghetti', 'Mjölk 3%'],
    ['Potatis', 'Ägg'],
    ['Ost', 'Ägg'],
    ['Vitlök', 'Lök'],
    ['Lök', 'Vitlök'],
    ['Ost', 'Rostbiff'],
    ['Smör', 'Jordnötssmör'],
    ['Mjölk', 'Kokosmjölk'],
    ['Ägg', 'Äggnudlar'],
    ['Lax', 'Laxerolja'],
    ['Socker', 'Vaniljsocker'],
  ])('does not take %s from a pantry with %s', (ingredient, pantry) => {
    expect(ingredientMatchesPantry(ingredient, item(pantry, 2))).toBe(false);
  });

  it.each([
    ['Mjölk', 'Mjölk 3%'],
    ['Lök', 'Gul lök'],
    ['Lök', 'Lökar'],
    ['Citron', 'Citroner'],
    ['Riven ost', 'Ost'],
    ['Ost', 'Riven ost 500 g'],
    ['Färsk dill', 'Dill'],
    ['Vispgrädde', 'Grädde'],
    ['Vetemjöl', 'Mjöl'],
    ['Tacoköttfärs', 'Köttfärs'],
    ['Krossade tomater', 'Tomater'],
    ['Torskfilé', 'Torsk'],
  ])('takes %s from a pantry with %s', (ingredient, pantry) => {
    expect(ingredientMatchesPantry(ingredient, item(pantry, 2))).toBe(true);
  });

  it.each([
    ['Kycklingfilé', 'chicken breast'],
    ['Kycklingfilé', 'Chicken Breasts'],
    ['Ägg', 'Eggs'],
    ['Vitlök', 'garlic'],
    ['Riven ost', 'Cheese'],
  ])('takes %s from a pantry with the English %s', (ingredient, pantry) => {
    expect(ingredientMatchesPantry(ingredient, item(pantry, 2))).toBe(true);
  });

  it.each([
    // Exact English names only.
    ['Kycklingfilé', 'chicken breast 500g'],
    ['Kycklingfilé', 'my chicken breast'],
    ['Lök', 'garlic'],
    ['Mjölk', 'coconut milk'],
    ['Mjölk', 'Milk 3%'],
    ['Ägg', 'eggplant'],
  ])('does not take %s from a pantry with the English %s', (ingredient, pantry) => {
    expect(ingredientMatchesPantry(ingredient, item(pantry, 2))).toBe(false);
  });

  it('finds every demo ingredient by the English name the app shows for it', () => {
    const unmatched = RECIPES.flatMap((r) =>
      r.ingredients
        .map((i) => [i.name, r.translations!.en!.ingredients[i.name].name])
        .filter(([swedish, english]) => !ingredientMatchesPantry(swedish, item(english, 2))),
    ).map(([swedish, english]) => `${swedish}: ${english}`);
    expect([...new Set(unmatched)]).toEqual([]);
  });

  it.each([
    ['Potatis', 'Potatisar'],
    ['Spaghetti', 'Spagetti'],
    ['Tortillabröd', 'Tortillas'],
    ['Rödlök', 'Rödlökar'],
    ['Morot', 'Morötter'],
    ['Laxfilé', 'Laxfiléer'],
  ])('takes %s from a pantry with the plural or spelling %s', (ingredient, pantry) => {
    expect(ingredientMatchesPantry(ingredient, item(pantry, 2))).toBe(true);
  });

  // More specific kinds standing in for each other is not decided yet.
  it.each([
    ['Köttfärs', 'Blandfärs'],
    ['Lök', 'Rödlökar'],
    ['Ost', 'Prästost'],
    ['Vispgrädde', 'Matlagningsgrädde'],
  ])('does not yet take %s from a pantry with %s', (ingredient, pantry) => {
    expect(ingredientMatchesPantry(ingredient, item(pantry, 2))).toBe(false);
  });

  // Worked out by hand. In the demo pantry, within five days: Mjölk, Vispgrädde, Köttfärs (and Äpplen).
  it.each([
    ['r-kottbullar', 3, ['Ströbröd', 'Smör', 'Lingonsylt']],
    ['r-falukorv', 1, ['Vetemjöl', 'Smör', 'Ost', 'Senap']],
    ['r-lax-ugn', 1, ['Laxfilé', 'Färsk dill', 'Citron', 'Smör']],
    ['r-pasta-aglio', 0, ['Vitlök', 'Chili', 'Persilja']],
    ['r-pannkakor', 1, ['Pannkaksmix', 'Smör', 'Lingonsylt', 'Socker']],
    ['r-tacogratang', 2, ['Tacokrydda', 'Krossade tomater', 'Majs', 'Tortillabröd', 'Riven ost', 'Nachochips']],
    ['r-fiskgratang', 2, ['Torskfilé', 'Purjolök', 'Riven ost', 'Smör', 'Dill']],
  ])('%s with the demo pantry', (id, expiring, missing) => {
    const [s] = rankSuggestions([RECIPES.find((r) => r.id === id)!], ctx());
    expect(s.missingIngredients.map((i) => i.name)).toEqual(missing);
    expect(s.expiringSoonCount).toBe(expiring);
  });

  it('has a hand-worked case for every demo recipe', () => {
    expect(RECIPES).toHaveLength(7);
  });
});

describe('rankSuggestions', () => {
  it('returns at most five suggestions, best first', () => {
    const result = rankSuggestions(RECIPES, ctx());
    expect(result.length).toBeLessThanOrEqual(5);
    expect(result.length).toBeGreaterThan(0);
    const scores = result.map((s) => s.score);
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
    expect(result[0].id).toBe(`sug-${result[0].recipe.id}`);
  });

  it('filters out recipes that break allergies', () => {
    const result = rankSuggestions(RECIPES, ctx({ allergies: ['Gluten'] }), 100);
    const titles = result.map((s) => s.recipe.title);
    expect(titles).not.toContain('Pasta aglio e olio');
    expect(titles).not.toContain('Pannkakor med lingonsylt');
  });

  it('keeps only vegan recipes for vegans', () => {
    const result = rankSuggestions(RECIPES, ctx({ dietary: ['Veganskt'] }), 100);
    expect(result.map((s) => s.recipe.id)).toEqual(['r-pasta-aglio']);
  });

  it('rewards recipes that use food expiring soon', () => {
    const recipe = RECIPES.find((r) => r.id === 'r-kottbullar')!;
    const fresh = rankSuggestions([recipe], ctx({}, [item('Köttfärs', 30)]))[0];
    const expiring = rankSuggestions([recipe], ctx({}, [item('Köttfärs', 1)]))[0];
    expect(expiring.expiringSoonCount).toBe(1);
    expect(fresh.expiringSoonCount).toBe(0);
    expect(expiring.score - fresh.score).toBe(20);
  });

  it('lists ingredients that are not in the pantry as missing', () => {
    const recipe = RECIPES.find((r) => r.id === 'r-kottbullar')!;
    const s = rankSuggestions([recipe], ctx({}, []))[0];
    expect(s.missingIngredients).toHaveLength(recipe.ingredients.length);
  });
});

describe('violatesRestrictions', () => {
  it('flags vegetarians on meat dishes', () => {
    const meat = RECIPES.find((r) => r.id === 'r-falukorv')!;
    expect(violatesRestrictions(meat, { ...DEMO_PREFERENCES, dietary: ['Vegetariskt'] })).toBe(true);
    expect(violatesRestrictions(meat, DEMO_PREFERENCES)).toBe(false);
  });
});

describe('pickBestStore', () => {
  it('prefers a closer store when it is the only difference', () => {
    const [a, b] = STORES;
    const near = { ...a, id: 'near', travelMinutes: { ...a.travelMinutes, bil: 1 } };
    const far = { ...b, id: 'far', travelMinutes: { ...b.travelMinutes, bil: 60 } };
    expect(pickBestStore([far, near], [], ['bil']).id).toBe('near');
  });
});

describe('transport', () => {
  const store = { ...STORES[0], travelMinutes: { gang: 20, cykel: 7, kollektivtrafik: 12, bil: 7 } };

  it('uses the fastest of the chosen modes only', () => {
    expect(fastestTravel(store, ['gang', 'kollektivtrafik'])).toEqual({ mode: 'kollektivtrafik', minutes: 12 });
    expect(fastestTravel(store, ['gang', 'cykel', 'bil'])).toEqual({ mode: 'cykel', minutes: 7 });
  });

  it('toggles modes and keeps the display order', () => {
    expect(toggleTransportMode(['bil'], 'gang')).toEqual(['gang', 'bil']);
    expect(toggleTransportMode(['gang', 'bil'], 'gang')).toEqual(['bil']);
  });

  it('reads naturally in Swedish', () => {
    expect(sv.travel(5, ['gang'])).toBe('5 min till fots');
    expect(sv.travel(5, ['gang', 'cykel', 'bil'])).toBe('5 min till fots, med cykel eller med bil');
    expect(en.travel(5, ['gang', 'cykel', 'bil'])).toBe('5 min on foot, by bike or by car');
  });

  it('gives suggestions the travel time and mode of the fastest choice', () => {
    const [s] = rankSuggestions(RECIPES, { ...ctx(), stores: [store], transportModes: ['gang', 'cykel'] });
    expect(s).toMatchObject({ travelMinutes: 7, travelMode: 'cykel' });
  });
});

describe('recipe and pantry helpers', () => {
  it('computes cost per serving', () => {
    const r = RECIPES[0];
    expect(recipeCostPerServingSek(r)).toBeCloseTo(recipeTotalCostSek(r) / r.servings);
  });

  it('sorts pantry by expiry without mutating the input', () => {
    const input = [item('b', 5), item('a', 1), item('c', -1)];
    expect(sortByExpiry(input).map((i) => i.name)).toEqual(['c', 'a', 'b']);
    expect(input.map((i) => i.name)).toEqual(['b', 'a', 'c']);
  });
});
