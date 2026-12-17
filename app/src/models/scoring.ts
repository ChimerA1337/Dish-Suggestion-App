import { daysUntil } from '../utils';
import { PantryItem, Preference, Product, Recipe, Store, Suggestion, TransportMode } from './types';
import { recipeTotalCostSek } from './recipe';
import { fastestTravel } from './transport';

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

/** Alias så att "Köttfärs" matchar skafferiets "Köttfärs", "Laxfilé" matchar "Lax", osv. */
const INGREDIENT_ALIASES: Record<string, string[]> = {
  köttfärs: ['kottfars', 'fars'],
  potatis: ['potatis'],
  mjölk: ['mjolk'],
  vispgrädde: ['gradde', 'vispgradde'],
  ägg: ['agg'],
  ströbröd: ['strobrod'],
  lök: ['lok', 'gul lok'],
  smör: ['smor'],
  lingonsylt: ['lingonsylt', 'sylt'],
  falukorv: ['falukorv'],
  vetemjöl: ['vetemjol', 'mjol'],
  ost: ['ost', 'riven ost'],
  senap: ['senap'],
  laxfilé: ['lax', 'laxfile'],
  'färsk dill': ['dill'],
  citron: ['citron'],
  torskfilé: ['torsk', 'fiskfile'],
  purjolök: ['purjolok'],
  spaghetti: ['spaghetti', 'pasta', 'penne'],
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

export function ingredientMatchesPantry(ingredientName: string, item: PantryItem): boolean {
  const ing = normalize(ingredientName);
  const pan = normalize(item.name);
  if (ing.includes(pan) || pan.includes(ing)) return true;
  const aliases = INGREDIENT_ALIASES[ing] ?? [];
  return aliases.some((a) => pan.includes(a) || ing.includes(a));
}

const ALLERGEN_KEYWORDS: Record<string, string[]> = {
  gluten: ['vetemjöl', 'mjöl', 'ströbröd', 'pasta', 'spaghetti', 'penne', 'tortilla', 'pannkaksmix'],
  laktos: ['mjölk', 'grädde', 'vispgrädde', 'smör', 'ost', 'parmesan'],
  nötter: ['nötter', 'mandel', 'hasselnöt'],
  ägg: ['ägg'],
  skaldjur: ['räkor', 'skaldjur', 'kräftor'],
};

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
    .filter((ing) => !usedPantry.some((item) => ingredientMatchesPantry(ing.name, item)))
    .map((ing) => `${ing.name} ${ing.amount} ${ing.unit}`);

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
  };
}

/** Recept som strider mot allergier/kosthållning filtreras bort helt. */
export function violatesRestrictions(recipe: Recipe, prefs: Preference): boolean {
  const ingNames = recipe.ingredients.map((i) => normalize(i.name));
  for (const allergy of prefs.allergies) {
    const keywords = ALLERGEN_KEYWORDS[normalize(allergy)] ?? [normalize(allergy)];
    if (ingNames.some((n) => keywords.some((k) => n.includes(k)))) return true;
  }
  const wantsVeg = prefs.dietary.some((d) => d.toLowerCase().includes('vegetarisk'));
  const wantsVegan = prefs.dietary.some((d) => d.toLowerCase().includes('vegan'));
  const isVeg = recipe.dietary.some((d) => d.toLowerCase().includes('vegetarisk'));
  const isVegan = recipe.dietary.some((d) => d.toLowerCase().includes('vegan'));
  if (wantsVegan && !isVegan) return true;
  if (wantsVeg && !isVeg) return true;
  return false;
}

/** Filtrerar, poängsätter och rangordnar recept till de `limit` bästa förslagen. */
export function rankSuggestions(recipes: Recipe[], ctx: ScoringContext, limit = 5): Suggestion[] {
  return recipes
    .filter((r) => !violatesRestrictions(r, ctx.preferences))
    .map((r) => ({ id: `sug-${r.id}`, ...scoreRecipe(r, ctx) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}
