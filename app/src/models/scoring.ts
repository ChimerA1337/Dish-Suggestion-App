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

/**
 * Other words in a pantry name that count as the ingredient, so that "Laxfilé" finds "Lax".
 * Compounds and plurals must be listed: names only match on whole words.
 */
const INGREDIENT_ALIASES: Record<string, string[]> = {
  köttfärs: ['kottfars', 'fars'],
  potatis: ['potatis'],
  mjölk: ['mjolk'],
  vispgrädde: ['gradde', 'vispgradde'],
  ägg: ['agg'],
  ströbröd: ['strobrod'],
  lök: ['lok', 'gul lok', 'lokar'],
  smör: ['smor'],
  lingonsylt: ['lingonsylt', 'sylt'],
  falukorv: ['falukorv'],
  vetemjöl: ['vetemjol', 'mjol'],
  ost: ['ost', 'riven ost'],
  senap: ['senap'],
  laxfilé: ['lax', 'laxfile'],
  'färsk dill': ['dill'],
  citron: ['citron', 'citroner'],
  torskfilé: ['torsk', 'fiskfile'],
  purjolök: ['purjolok'],
  spaghetti: ['spaghetti', 'spagetti', 'pasta', 'penne'],
  vitlök: ['vitlok'],
  olivolja: ['olivolja', 'olja'],
  chili: ['chili'],
  persilja: ['persilja'],
  parmesan: ['parmesan'],
  pannkaksmix: ['pannkaksmix', 'mjol'],
  socker: ['socker'],
  tacoköttfärs: ['kottfars', 'tacokottfars'],
  tacokrydda: ['tacokrydda'],
  'krossade tomater': ['tomat', 'krossade tomater'],
  majs: ['majs'],
  tortillabröd: ['tortilla'],
  'riven ost': ['ost'],
  nachochips: ['chips', 'nachochips'],
};

// Looked up by normalised name, or keys with å, ä and ö would never be found.
const ALIASES = new Map(Object.entries(INGREDIENT_ALIASES).map(([name, aliases]) => [normalize(name), aliases]));

/** Whole words only: "lok" is in "gul lok" but not in "vitlok". */
const hasWords = (name: string, words: string) => ` ${name} `.includes(` ${words} `);

const TABLE = (ingredientTable.english as [string[], string[]][]).map(
  ([swedish, english]) => [swedish.map(normalize), english.map(normalize)] as const,
);

const isPlural = (word: string, singular: string) =>
  ['r', 'n', 'ar', 'er', 'or', 'ter', 's'].some((end) => word === singular + end) ||
  // flicka → flickor, gurka → gurkor
  (/[ae]$/.test(singular) && ['or', 'ar'].some((end) => word === singular.slice(0, -1) + end));

// The table lists plurals beside other names for an entry. Only the plurals are taken:
// its other names may be different kinds, which must not stand in for each other.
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
// Only for finding food at home: the allergy rules never see this.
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

// What may stand in for an ingredient although it is another kind. One way only: a recipe
// with "Rödlök" is not covered by "Lök". The allergy rules never see this either.
const CHEESES = ['prästost', 'herrgårdsost', 'hushållsost', 'lagrad ost', 'hårdost'];
const STAND_INS = new Map(
  Object.entries({
    köttfärs: ['blandfärs', 'nötfärs'],
    lök: ['gul lök', 'rödlök'],
    ost: CHEESES,
    'riven ost': ['ost', ...CHEESES],
    vispgrädde: ['grädde'],
    smör: ['osaltat smör'],
  }).map(([ingredient, others]) => [normalize(ingredient), others.map(normalize)]),
);

// Milk is matched on the whole name, or "Laktosfri mjölk" would pass for it. A brand and
// the fat content or size may come with it.
const MILKS = ['mjölk', 'mellanmjölk', 'lättmjölk', 'standardmjölk', 'minimjölk', 'helmjölk'].map(normalize);
const BRANDS = ['arla', 'garant', 'ica', 'coop'];
const isPlainMilk = (name: string) =>
  MILKS.includes(
    name
      .split(' ')
      .filter((word) => !BRANDS.includes(word) && !/^(\d+(l|dl|ml)?|l|dl|ml)$/.test(word))
      .join(' '),
  );

/** Both names normalised. */
function swedishMatch(ing: string, pan: string): boolean {
  if (ing === 'mjolk') return isPlainMilk(pan);
  if (STAND_INS.get(ing)?.some((other) => hasWords(pan, other))) return true;
  // Either "Mjölk 3%" names the ingredient, or "Ost" is part of "Riven ost".
  return hasWords(ing, pan) || [ing, ...(ALIASES.get(ing) ?? [])].some((a) => hasWords(pan, a));
}

export function ingredientMatchesPantry(ingredientName: string, item: PantryItem): boolean {
  const ing = normalize(ingredientName);
  const pan = normalize(item.name);
  if (!pan) return false;
  if (swedishMatch(ing, pan)) return true;
  const singular = PLURALS.get(pan);
  if (singular && swedishMatch(ing, singular)) return true;
  // An English name must mean the ingredient itself, or something that may stand in for it.
  const meant = ENGLISH.get(pan);
  if (!meant) return false;
  if (ing === 'mjolk') return isPlainMilk(meant);
  return ing === meant || !!STAND_INS.get(ing)?.includes(meant);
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
