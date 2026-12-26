import moreRecipes from '../../src/data/mock/moreRecipes.json';
import { DEMO_PANTRY, DEMO_PREFERENCES, PRODUCTS, RECIPES, STORES } from '../../src/data/mock/mockData';
import {
  ingredientKey,
  ingredientMatchesPantry,
  pantryCovers,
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
import rules from '../../src/models/restrictionRules.json';
import { PantryItem, Preference } from '../../src/models/types';
import { daysFromNow } from '../../src/utils';

const MORE_RECIPE_IDS = new Set(moreRecipes.map((r) => r.id));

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
    expect(ingredientMatchesPantry('Spaghetti', item('Pasta', 2))).toBe(true);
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
    ['Torskfilé', 'Torsk'],
  ])('takes %s from a pantry with %s', (ingredient, pantry) => {
    expect(ingredientMatchesPantry(ingredient, item(pantry, 2))).toBe(true);
  });

  it.each([
    ['Kycklingfilé', 'chicken breast'],
    ['Kycklingfilé', 'Chicken Breasts'],
    ['Kycklingfilé', 'chicken breast 500g'],
    ['Mjölk', 'Milk 3%'],
    ['Ägg', 'Eggs'],
    ['Vitlök', 'garlic'],
    ['Riven ost', 'Cheese'],
  ])('takes %s from a pantry with the English %s', (ingredient, pantry) => {
    expect(ingredientMatchesPantry(ingredient, item(pantry, 2))).toBe(true);
  });

  it.each([
    // Exact English names only.
    ['Kycklingfilé', 'my chicken breast'],
    ['Lök', 'garlic'],
    ['Mjölk', 'coconut milk'],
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
    ['Rödlök', 'Rödlökar'],
    ['Morot', 'Morötter'],
    ['Laxfilé', 'Laxfiléer'],
  ])('takes %s from a pantry with the plural or spelling %s', (ingredient, pantry) => {
    expect(ingredientMatchesPantry(ingredient, item(pantry, 2))).toBe(true);
  });

  // Approved stand-ins, one way: pantry item → what it counts as.
  it.each([
    ['Köttfärs', 'Blandfärs'],
    ['Köttfärs', 'Nötfärs'],
    ['Lök', 'Gul lök'],
    ['Lök', 'Rödlökar'],
    ['Ost', 'Prästost'],
    ['Ost', 'Herrgårdsost'],
    ['Ost', 'Hushållsost'],
    ['Ost', 'Lagrad ost'],
    ['Riven ost', 'Hårdost'],
    ['Riven ost', 'Prästost'],
    ['Mjölk', 'Mellanmjölk'],
    ['Mjölk', 'Arla Mellanmjölk 1,5% 1 l'],
    ['Mjölk', 'ICA lättmjölk'],
    ['Mjölk', 'Garant standardmjölk'],
    ['Mjölk', 'Coop minimjölk'],
    ['Mjölk', 'Helmjölk'],
    ['Mjölk', 'Arla mjölk 3%'],
    ['Vispgrädde', 'Grädde'],
    ['Smör', 'Osaltat smör'],
  ])('lets %s be covered by %s', (ingredient, pantry) => {
    expect(ingredientMatchesPantry(ingredient, item(pantry, 2))).toBe(true);
  });

  it.each([
    ['Köttfärs', 'Kycklingfärs'],
    ['Köttfärs', 'Lammfärs'],
    ['Köttfärs', 'Viltfärs'],
    ['Lök', 'Vitlök'],
    ['Lök', 'Purjolök'],
    ['Lök', 'Salladslök'],
    ['Ost', 'Fetaost'],
    ['Ost', 'Mozzarella'],
    ['Ost', 'Färskost'],
    ['Mjölk', 'Arla laktosfri mjölk'],
    ['Mjölk', 'Laktosfri mjölk'],
    ['Mjölk', 'Havremjölk'],
    ['Mjölk', 'Okänd mellanmjölk'],
    ['Vispgrädde', 'Matlagningsgrädde'],
    ['Vispgrädde', 'Kaffegrädde'],
    // One way only.
    ['Rödlök', 'Lök'],
    ['Blandfärs', 'Köttfärs'],
    ['Mellanmjölk', 'Mjölk'],
    // English names do not cross kinds except as above.
    ['Vispgrädde', 'Cooking cream'],
    ['Vispgrädde', 'Single cream'],
    ['Köttfärs', 'Lamb mince'],
    ['Köttfärs', 'Pork mince'],
    ['Citron', 'Lemon juice'],
    ['Olivolja', 'Oil'],
    ['Krossade tomater', 'Tomatoes'],
  ])('does not let %s be covered by %s', (ingredient, pantry) => {
    expect(ingredientMatchesPantry(ingredient, item(pantry, 2))).toBe(false);
  });

  it.each([
    ['Vispgrädde', 'Whipping cream'],
    ['Vispgrädde', 'Cream'],
    ['Köttfärs', 'Beef mince'],
    ['Köttfärs', 'Mince'],
    ['Lök', 'Red onions'],
    ['Riven ost', 'Grated cheese'],
    ['Mjölk', 'Semi-skimmed milk'],
    ['Mjölk', 'Milk'],
    ['Laxfilé', 'Salmon fillets'],
    ['Krossade tomater', 'Chopped tomatoes'],
  ])('takes %s from the English %s', (ingredient, pantry) => {
    expect(ingredientMatchesPantry(ingredient, item(pantry, 2))).toBe(true);
  });

  it('never lets what is in the pantry change what an allergy rules out', () => {
    const standIns = ['Blandfärs', 'Rödlök', 'Prästost', 'Arla mellanmjölk', 'Grädde', 'Osaltat smör'].map((n) =>
      item(n, 2),
    );
    for (const allergy of ['Gluten', 'Laktos', 'Mjölk', 'Ägg']) {
      const ids = (pantry: PantryItem[]) =>
        rankSuggestions(RECIPES, ctx({ allergies: [allergy] }, pantry), 100)
          .map((s) => s.recipe.id)
          .sort();
      expect(ids(standIns)).toEqual(ids([]));
    }
  });

  it.each([
    ['Olivolja', 'Olja'],
    ['Pannkaksmix', 'Mjöl'],
    ['Krossade tomater', 'Tomat'],
    ['Krossade tomater', 'Tomater'],
    ['Mjölk', 'Ekologisk laktosfri mjölk'],
    ['Mjölk', 'Mjölk eko ko'],
  ])('no longer takes %s from %s', (ingredient, pantry) => {
    expect(ingredientMatchesPantry(ingredient, item(pantry, 2))).toBe(false);
  });

  it.each([
    ['Spaghetti', 'Pasta'],
    ['Mjölk', 'Ekologisk mjölk'],
    ['Mjölk', 'Arla Eko mellanmjölk 1 l'],
    ['Lax', 'Salmon'],
    ['Laxfilé', 'Salmon'],
    ['Torsk', 'Cod'],
    ['Torskfilé', 'Cod'],
  ])('takes %s from %s', (ingredient, pantry) => {
    expect(ingredientMatchesPantry(ingredient, item(pantry, 2))).toBe(true);
  });

  // A word that is not known to be neutral means another food.
  it.each([
    ['Köttfärs', 'Vegansk färs'],
    ['Köttfärs', 'Växtbaserad färs'],
    ['Köttfärs', 'Vegetarisk färs'],
    ['Vispgrädde', 'Vegansk grädde'],
    ['Vispgrädde', 'Växtbaserad grädde'],
    ['Vispgrädde', 'Mjölkfri grädde'],
    ['Smör', 'Vegansk smör'],
    ['Smör', 'Mjölkfritt smör'],
    ['Ost', 'Vegansk ost'],
    ['Spaghetti', 'Spaghetti squash'],
    ['Olivolja', 'Tonfisk i olja'],
    ['Nachochips', 'Potato chips'],
    ['Nachochips', 'Oven chips'],
    ['Nachochips', 'Chips'],
    ['Tortillabröd', 'Tortilla chips'],
    ['Färsk dill', 'Dill pickles'],
    ['Lök', 'Rostad lök'],
    ['Chili', 'Sweet chili sauce'],
    ['Pannkaksmix', 'Mjöl'],
    ['Glutenfri pasta', 'Pasta'],
    ['Laktosfri mjölk', 'Mjölk'],
    ['Vegansk grädde', 'Grädde'],
    ['Tonfisk i olja', 'Olja'],
    ['Ris noodles', 'Ris'],
    ['Pasta', 'Glutenfri pasta'],
    ['Pasta', 'Färsk pasta'],
    ['Ost', 'Färsk ost'],
    ['Lingonsylt', 'Sylt'],
    ['Ättiksprit 12%', 'Ättiksprit 24%'],
    ['Mjölk', 'Glutenfri mjölk'],
    // Not on the approved list: seasoned mince and a tortilla that may contain egg.
    ['Tacoköttfärs', 'Köttfärs'],
    ['Tortillabröd', 'Tortillas'],
  ])('does not take %s from a pantry with %s', (ingredient, pantry) => {
    expect(ingredientMatchesPantry(ingredient, item(pantry, 2))).toBe(false);
  });

  it.each([
    ['Mjölk', 'Ekologisk mjölk'],
    ['Mjölk', 'Färsk mjölk'],
    ['Mjölk', 'Arla Ko mjölk'],
    ['Köttfärs', 'ICA Ekologisk köttfärs 12% 500 g'],
  ])('takes %s from a pantry with %s, neutral words aside', (ingredient, pantry) => {
    expect(ingredientMatchesPantry(ingredient, item(pantry, 2))).toBe(true);
  });

  // Every name in the table, as a pantry item, against every ingredient of another entry.
  it('matches between table entries only the approved pairs', () => {
    const table = rules.english as [string[], string[]][];
    const entriesByKey = new Map<string, Set<number>>();
    table.forEach(([swedish], entry) => {
      for (const name of swedish) {
        const key = ingredientKey(name);
        entriesByKey.set(key, (entriesByKey.get(key) ?? new Set()).add(entry));
      }
    });
    const crossings = new Set<string>();
    table.forEach(([swedish, english], entry) => {
      for (const pantry of [...swedish, ...english]) {
        for (const key of pantryCovers(pantry)) {
          for (const other of entriesByKey.get(key) ?? []) {
            if (other !== entry) crossings.add(`${table[entry][0][0]} -> ${table[other][0][0]}`);
          }
        }
      }
    });
    expect([...crossings].sort()).toEqual([
      'Gul lök -> Lök',
      'Herrgårdsost -> Ost',
      'Hushållsost -> Ost',
      'Pasta -> Spaghetti',
      'Prästost -> Ost',
      'Rödlök -> Lök',
    ]);
  });

  // Worked out by hand. In the demo pantry, within five days: Mjölk, Vispgrädde, Köttfärs (and Äpplen).
  it.each([
    ['r-kottbullar', 3, ['Ströbröd', 'Smör', 'Lingonsylt']],
    ['r-falukorv', 1, ['Vetemjöl', 'Smör', 'Ost', 'Senap']],
    ['r-lax-ugn', 1, ['Laxfilé', 'Färsk dill', 'Citron', 'Smör']],
    ['r-pasta-aglio', 0, ['Vitlök', 'Chili', 'Persilja']],
    ['r-pannkakor', 1, ['Pannkaksmix', 'Smör', 'Lingonsylt', 'Socker']],
    ['r-tacogratang', 1, ['Tacoköttfärs', 'Tacokrydda', 'Krossade tomater', 'Majs', 'Tortillabröd', 'Riven ost', 'Nachochips']],
    ['r-fiskgratang', 2, ['Torskfilé', 'Purjolök', 'Riven ost', 'Smör', 'Dill']],
  ])('%s with the demo pantry', (id, expiring, missing) => {
    const [s] = rankSuggestions([RECIPES.find((r) => r.id === id)!], ctx());
    expect(s.missingIngredients.map((i) => i.name)).toEqual(missing);
    expect(s.expiringSoonCount).toBe(expiring);
  });

  it('has a hand-worked case for every demo recipe', () => {
    // The 25 later recipes (moreRecipes.json) have no hand-worked pantry case.
    expect(RECIPES.filter((r) => !MORE_RECIPE_IDS.has(r.id))).toHaveLength(7);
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
    // Of the seven hand-written demo recipes; the later ones are counted in recipeCoverage.test.ts.
    const demo = RECIPES.filter((r) => !MORE_RECIPE_IDS.has(r.id));
    const result = rankSuggestions(demo, ctx({ dietary: ['Veganskt'] }), 100);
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

describe('identical names always match', () => {
  const stock = (name: string) => ({ ...DEMO_PANTRY[0], name });
  it.each([
    ['Mjölk 3%', 'Mjölk 3%'],
    ['Ättiksprit 12%', 'Ättiksprit 12%'],
    ['Yoghurt 10%', 'Yoghurt 10%'],
    ['Grädde 40%', 'Grädde 40%'],
    ['Mjölk 3%', 'Arla mjölk 3% 1 l'],
    ['Grädde 40%', 'Grädde 40% 5 dl'],
    ['Köttfärs 12%', 'ICA Ekologisk köttfärs 12% 500 g'],
  ])('%s is covered by %s', (ingredient, pantry) => {
    expect(ingredientMatchesPantry(ingredient, stock(pantry))).toBe(true);
  });

  it.each([
    ['Grädde 40%', 'Grädde 15%'],
    ['Grädde 15%', 'Grädde 40% 5 dl'],
    ['Ättiksprit 24%', 'Ättiksprit 12%'],
    ['Mjölk 3%', 'Mjölk 1.5%'],
  ])('%s is not covered by %s', (ingredient, pantry) => {
    expect(ingredientMatchesPantry(ingredient, stock(pantry))).toBe(false);
  });
});
