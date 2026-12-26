import { daysUntil } from '../utils';
import ingredientTable from './restrictionRules.json';
import { PantryItem, Preference, Product, Recipe, Store, Suggestion, TransportMode } from './types';
import { recipeTotalCostSek } from './recipe';
import { rennetCheeses } from './rennet';
import { fastestTravel } from './transport';
import { restrictionViolations } from './violations';

// Pure domain logic: no I/O, no React. Mirrors the backend scoring contract
// until the app talks to the real matching engine.

export const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

// Finding food at home. A pantry item covers an ingredient only when the whole names mean the
// same food, or the pair is listed below. An unknown word means no match: a missed match puts
// one thing too many on the shopping list, a wrong one can make someone ill ("Laktosfri
// mjölk" must never be covered by "Mjölk"). The allergy rules use none of this.

const TABLE = (ingredientTable.english as [string[], string[]][]).map(
  ([swedish, english]) => [swedish.map(normalize), english.map(normalize)] as const,
);

const isPlural = (word: string, singular: string) =>
  ['r', 'n', 'ar', 'er', 'or', 'ter', 's'].some((end) => word === singular + end) ||
  // flicka → flickor, gurka → gurkor
  (/[ae]$/.test(singular) && ['or', 'ar'].some((end) => word === singular.slice(0, -1) + end));

// The table lists plurals beside other names for an entry. Only the plurals are taken:
// its other names may be different kinds.
const PLURALS = new Map(
  TABLE.flatMap(([swedish]) =>
    swedish.flatMap((word) => {
      const singular = swedish.find((name) => isPlural(word, name));
      return singular ? [[word, singular] as [string, string]] : [];
    }),
  ),
);

const namesPairs = (record: Record<string, string>) =>
  Object.entries(record).map(([a, b]) => [normalize(a), normalize(b)] as [string, string]);

// Two Swedish names for exactly the same food.
const SAME = new Map(
  namesPairs({
    spagetti: 'spaghetti',
    'gula lökar': 'gul lök',
    'röd lök': 'rödlök',
    purjo: 'purjolök',
    vårlök: 'salladslök',
    mjöl: 'vetemjöl',
    strösocker: 'socker',
    nachos: 'nachochips',
    potatischips: 'chips',
  }),
);

// Words that never change what the food is. "Glutenfri", "laktosfri", "vegansk" and the like
// must never be added.
const NEUTRAL = ['ekologisk', 'eko', 'arla', 'garant', 'ica', 'coop'];
// "Färsk" only where fresh is what the recipe means anyway: fresh pasta or cheese is not.
const FRESH_IS_NEUTRAL = [
  'mjölk', 'dill', 'persilja', 'basilika', 'koriander', 'mynta', 'timjan', 'rosmarin', 'ingefära', 'spenat',
].map(normalize);
// Sizes and fat percentages on a pack: "3", "500g", "1 l".
const SIZE = /^(\d+(l|dl|ml|g|kg|st)?|l|dl|ml|g|kg|st|forp|nat)$/;
const UNIT = /^(l|dl|ml|g|kg|st|forp)$/;

/** "3" in "Mjölk 3%" (percent signs are gone by now) is a fat percentage, "1" in "1 l" is not. */
const isPercentage = (word: string, next?: string) => /^\d+$/.test(word) && !(next && UNIT.test(next));

/** The name without neutral words, as one of the names used for that food. */
function foodName(name: string, fromPack: boolean, keepPercentages = false): string {
  const words = normalize(name).split(' ');
  const kept = words.filter(
    (word, i) =>
      !NEUTRAL.includes(word) &&
      // "Arla Ko" is the dairy's name for its milk.
      !(word === 'ko' && words[i - 1] === 'arla') &&
      !(word === 'farsk' && FRESH_IS_NEUTRAL.includes(words[i + 1])) &&
      // Recipe ingredients keep their numbers: "Ättiksprit 12%" is not 24%.
      !(fromPack && SIZE.test(word) && !(keepPercentages && isPercentage(word, words[i + 1]))),
  );
  const bare = kept.join(' ');
  const singular = PLURALS.get(bare) ?? bare;
  return SAME.get(singular) ?? singular;
}

// English names that mean one particular kind within their entry.
const ENGLISH_KINDS = namesPairs({
  'whipping cream': 'vispgrädde',
  'heavy cream': 'vispgrädde',
  'double cream': 'vispgrädde',
  'beef mince': 'nötfärs',
  'minced beef': 'nötfärs',
  'ground beef': 'nötfärs',
  'brown onion': 'gul lök',
  'brown onions': 'gul lök',
  'grated cheese': 'riven ost',
  'hard cheese': 'hårdost',
  'unsalted butter': 'osaltat smör',
  'semi-skimmed milk': 'mellanmjölk',
  'skimmed milk': 'lättmjölk',
  'low-fat milk': 'lättmjölk',
  'whole milk': 'standardmjölk',
  'salmon fillet': 'laxfilé',
  'salmon fillets': 'laxfilé',
  'cod fillet': 'torskfilé',
  'cod fillets': 'torskfilé',
  'fresh dill': 'färsk dill',
  'flour tortilla': 'tortillabröd',
  'flour tortillas': 'tortillabröd',
  'wheat flour': 'vetemjöl',
  'plain wheat flour': 'vetemjöl',
  'plain flour': 'vetemjöl',
  'all-purpose flour': 'vetemjöl',
  flour: 'vetemjöl',
  'taco spice mix': 'tacokrydda',
  'taco seasoning mix': 'tacokrydda',
  'crushed tomatoes': 'krossade tomater',
  'chopped tomatoes': 'krossade tomater',
  'tinned tomatoes': 'krossade tomater',
  'canned tomatoes': 'krossade tomater',
  'diced tomatoes': 'krossade tomater',
});

const isEnglishPlural = (a: string, b: string) => [a + 's', a + 'es'].includes(b) || [b + 's', b + 'es'].includes(a);

// English pantry name → the Swedish name it means, never a different kind in the same entry.
const ENGLISH = new Map([
  ...TABLE.flatMap(([swedish, english]) => {
    // With several kinds in an entry, only its first English name is sure to mean the first.
    const oneKind = swedish.every((name) => name === swedish[0] || PLURALS.has(name));
    return english
      .filter((name) => oneKind || name === english[0] || isEnglishPlural(name, english[0]))
      .map((name): [string, string] => [name, swedish[0]]);
  }),
  ...ENGLISH_KINDS,
]);

// The approved stand-ins: ingredient, and what else at home covers it. One way only: a recipe
// with "Rödlök" is not covered by "Lök".
const CHEESES = ['prästost', 'herrgårdsost', 'hushållsost', 'lagrad ost', 'hårdost'];
const STAND_INS = new Map(
  Object.entries({
    köttfärs: ['blandfärs', 'nötfärs'],
    lök: ['gul lök', 'rödlök'],
    ost: ['riven ost', ...CHEESES],
    'riven ost': ['ost', ...CHEESES],
    mjölk: ['mellanmjölk', 'lättmjölk', 'standardmjölk', 'minimjölk', 'helmjölk'],
    vispgrädde: ['grädde'],
    smör: ['osaltat smör'],
    spaghetti: ['pasta'],
    laxfilé: ['lax'],
    torskfilé: ['torsk'],
  }).map(([ingredient, others]) => [normalize(ingredient), others.map(normalize)]),
);

/** The food names (see `ingredientKey`) that a pantry item with this name covers. */
export function pantryCovers(pantryName: string): Set<string> {
  const name = foodName(pantryName, true);
  if (!name) return new Set();
  // The same name as on a recipe always matches, and so does the recipe's own "Mjölk 3%"
  // with the pack size left out. Without the percentage "Grädde 15%" would be covered by
  // "Grädde 40%", so it is only ever dropped, never added.
  const forms = [name, foodName(pantryName, true, true), foodName(pantryName, false)];
  const names = forms.flatMap((form) => {
    const meant = ENGLISH.get(form);
    return meant ? [form, foodName(meant, false)] : [form];
  });
  const covered = new Set(names);
  for (const [ingredient, others] of STAND_INS) {
    if (names.some((n) => others.includes(n))) covered.add(ingredient);
  }
  // The English words cover both the fish and its fillet, as the Swedish pairs do.
  if (name === 'salmon') covered.add('lax').add('laxfile');
  if (name === 'cod') covered.add('torsk').add('torskfile');
  return covered;
}

/** A recipe ingredient's name in the form `pantryCovers` lists. */
export const ingredientKey = (ingredientName: string) => foodName(ingredientName, false);

export function ingredientMatchesPantry(ingredientName: string, item: PantryItem): boolean {
  return pantryCovers(item.name).has(ingredientKey(ingredientName));
}

export interface ScoringContext {
  pantry: PantryItem[];
  preferences: Preference;
  transportModes: TransportMode[];
  /** Butiker att välja bland; den första är fallback. */
  stores: Store[];
  /** Produktkatalog, används för att uppskatta prisnivå per butik. */
  products: Product[];
}

/** Bästa butik: billigast + närmast, viktad mot restid. */
export function pickBestStore(stores: Store[], products: Product[], transportModes: TransportMode[]): Store {
  let bestStore: Store = stores[0];
  let bestStoreScore = -Infinity;
  for (const store of stores) {
    const storeProducts = products.filter((p) => p.storeId === store.id);
    const avgPrice = storeProducts.reduce((s, p) => s + p.priceSek, 0) / Math.max(1, storeProducts.length);
    const travel = fastestTravel(store, transportModes).minutes;
    const s = -avgPrice * 0.3 - travel * 1.5;
    if (s > bestStoreScore) {
      bestStoreScore = s;
      bestStore = store;
    }
  }
  return bestStore;
}

export function scoreRecipe(recipe: Recipe, ctx: ScoringContext): Omit<Suggestion, 'id'> {
  const { pantry, preferences, transportModes } = ctx;

  const totalCostSek = recipeTotalCostSek(recipe);
  const costPerServingSek = totalCostSek / recipe.servings;

  // Varor i skafferiet som receptet använder
  const usedPantry = pantry.filter((item) =>
    recipe.ingredients.some((ing) => ingredientMatchesPantry(ing.name, item)),
  );
  const expiringSoon = usedPantry.filter((item) => daysUntil(item.expiresAt) <= 5);
  const missingIngredients = recipe.ingredients
    .filter((ing) => !usedPantry.some((item) => ingredientMatchesPantry(ing.name, item)));

  const bestStore = pickBestStore(ctx.stores, ctx.products, transportModes);
  const { mode: travelMode, minutes: travelMinutes } = fastestTravel(bestStore, transportModes);

  // Poängsättning
  let score = 100;
  // Budget: bonus om inom budget, annars avdrag i förhållande till överskridande
  if (costPerServingSek <= preferences.budgetPerMealSek) {
    score += 25;
  } else {
    score -= Math.min(60, ((costPerServingSek - preferences.budgetPerMealSek) / preferences.budgetPerMealSek) * 100);
  }
  // Favoritkök
  if (recipe.cuisines.some((c) => preferences.cuisines.includes(c))) score += 15;
  // Använder varor som går ut snart
  score += expiringSoon.length * 20;
  // Saknade ingredienser kostar lite poäng
  score -= missingIngredients.length * 4;
  // Restid
  score -= travelMinutes * 0.5;
  // Ogillade ingredienser
  const disliked = recipe.ingredients.filter((ing) =>
    preferences.dislikes.some((d) => normalize(ing.name).includes(normalize(d))),
  );
  score -= disliked.length * 15;

  return {
    recipe,
    score: Math.round(score * 10) / 10,
    costPerServingSek: Math.round(costPerServingSek * 100) / 100,
    totalCostSek: Math.round(totalCostSek * 100) / 100,
    store: bestStore,
    travelMinutes,
    travelMode,
    expiringSoonCount: expiringSoon.length,
    missingIngredients,
    rennetCheeses: rennetCheeses(recipe, preferences),
  };
}

/** Recept som strider mot allergier/kosthållning filtreras bort helt. */
export function violatesRestrictions(recipe: Recipe, prefs: Preference): boolean {
  return restrictionViolations(recipe, prefs).length > 0;
}

/** Filtrerar, poängsätter och rangordnar recept till de `limit` bästa förslagen. */
export function rankSuggestions(recipes: Recipe[], ctx: ScoringContext, limit = 5): Suggestion[] {
  return recipes
    .filter((r) => !violatesRestrictions(r, ctx.preferences))
    .map((r) => ({ id: `sug-${r.id}`, ...scoreRecipe(r, ctx) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}
