import {
  PantryItem,
  Preference,
  Product,
  Recipe,
  ShoppingList,
  ShoppingListItem,
  Store,
  Suggestion,
  TransportMode,
  User,
} from '../types';
import { daysUntil } from '../utils';
import {
  DEMO_PANTRY,
  DEMO_PREFERENCES,
  DEMO_USER,
  PRODUCTS,
  RECIPES,
  STORES,
} from './mockData';

// ---------------------------------------------------------------------------
// Enkelt tillstånd i minnet (ersätts av riktiga backend-anrop senare)
// ---------------------------------------------------------------------------

let pantry: PantryItem[] = [...DEMO_PANTRY];
let shoppingList: ShoppingList = { id: 'list-demo', items: [], updatedAt: new Date().toISOString() };
let preferences: Preference = { ...DEMO_PREFERENCES };
let user: User = { ...DEMO_USER };
let onboarded = false;

const delay = (ms = 350) => new Promise((resolve) => setTimeout(resolve, ms));

let idCounter = 1000;
const nextId = (prefix: string) => `${prefix}-${idCounter++}`;

// ---------------------------------------------------------------------------
// Normalisering & matchning mellan receptingredienser och skafferivaror
// ---------------------------------------------------------------------------

const normalize = (s: string) =>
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

function ingredientMatchesPantry(ingredientName: string, item: PantryItem): boolean {
  const ing = normalize(ingredientName);
  const pan = normalize(item.name);
  if (ing.includes(pan) || pan.includes(ing)) return true;
  const aliases = INGREDIENT_ALIASES[ing] ?? [];
  return aliases.some((a) => pan.includes(a) || ing.includes(a));
}

// ---------------------------------------------------------------------------
// Scoring — efterliknar backend-kontraktet
// ---------------------------------------------------------------------------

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
  transportMode: TransportMode;
}

export function scoreRecipe(recipe: Recipe, ctx: ScoringContext): Omit<Suggestion, 'id'> {
  const { pantry, preferences, transportMode } = ctx;

  const totalCostSek = recipe.ingredients.reduce((sum, i) => sum + i.estimatedPriceSek, 0);
  const costPerServingSek = totalCostSek / recipe.servings;

  // Varor i skafferiet som receptet använder
  const usedPantry = pantry.filter((item) =>
    recipe.ingredients.some((ing) => ingredientMatchesPantry(ing.name, item)),
  );
  const expiringSoon = usedPantry.filter((item) => daysUntil(item.expiresAt) <= 5);
  const missingIngredients = recipe.ingredients
    .filter((ing) => !usedPantry.some((item) => ingredientMatchesPantry(ing.name, item)))
    .map((ing) => `${ing.name} ${ing.amount} ${ing.unit}`);

  // Bästa butik: billigast + närmast, viktad mot restid
  let bestStore: Store = STORES[0];
  let bestStoreScore = -Infinity;
  for (const store of STORES) {
    const avgPrice = PRODUCTS.filter((p) => p.storeId === store.id).reduce(
      (s, p) => s + p.priceSek, 0) / Math.max(1, PRODUCTS.filter((p) => p.storeId === store.id).length);
    const travel = store.travelMinutes[transportMode];
    const s = -avgPrice * 0.3 - travel * 1.5;
    if (s > bestStoreScore) {
      bestStoreScore = s;
      bestStore = store;
    }
  }
  const travelMinutes = bestStore.travelMinutes[transportMode];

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
    expiringSoonCount: expiringSoon.length,
    missingIngredients,
  };
}

/** Recept som strider mot allergier/kosthållning filtreras bort helt. */
function violatesRestrictions(recipe: Recipe, prefs: Preference): boolean {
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

// ---------------------------------------------------------------------------
// Mock-API (async med konstgjord fördröjning)
// ---------------------------------------------------------------------------

export async function getSuggestions(): Promise<Suggestion[]> {
  await delay(450);
  const ctx: ScoringContext = { pantry, preferences, transportMode: user.transportMode };
  return RECIPES.filter((r) => !violatesRestrictions(r, preferences))
    .map((r) => ({ id: `sug-${r.id}`, ...scoreRecipe(r, ctx) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
}

export async function getPantry(): Promise<PantryItem[]> {
  await delay(250);
  return [...pantry].sort((a, b) => daysUntil(a.expiresAt) - daysUntil(b.expiresAt));
}

export async function addPantryItem(item: Omit<PantryItem, 'id' | 'addedAt'>): Promise<PantryItem> {
  await delay(300);
  const created: PantryItem = { ...item, id: nextId('pan'), addedAt: new Date().toISOString() };
  pantry = [...pantry, created];
  return created;
}

export async function getStores(): Promise<Store[]> {
  await delay(300);
  const mode = user.transportMode;
  return [...STORES].sort((a, b) => a.travelMinutes[mode] - b.travelMinutes[mode]);
}

export async function getRecipes(): Promise<Recipe[]> {
  await delay(300);
  return [...RECIPES];
}

export async function getRecipe(id: string): Promise<Recipe | undefined> {
  await delay(250);
  return RECIPES.find((r) => r.id === id);
}

export async function getPreferences(): Promise<Preference> {
  await delay(200);
  return { ...preferences };
}

export async function updatePreferences(update: Partial<Preference>): Promise<Preference> {
  await delay(300);
  preferences = { ...preferences, ...update };
  return { ...preferences };
}

export async function getUser(): Promise<User> {
  await delay(200);
  return { ...user };
}

export async function updateUser(update: Partial<User>): Promise<User> {
  await delay(300);
  user = { ...user, ...update };
  return { ...user };
}

export async function getShoppingList(): Promise<ShoppingList> {
  await delay(250);
  return { ...shoppingList, items: [...shoppingList.items] };
}

export async function addToShoppingList(items: Array<Omit<ShoppingListItem, 'id' | 'checked'>>): Promise<ShoppingList> {
  await delay(300);
  const created = items.map((i) => ({ ...i, id: nextId('shop'), checked: false }));
  shoppingList = { ...shoppingList, items: [...shoppingList.items, ...created], updatedAt: new Date().toISOString() };
  return { ...shoppingList, items: [...shoppingList.items] };
}

export async function toggleShoppingListItem(id: string): Promise<ShoppingList> {
  await delay(150);
  shoppingList = {
    ...shoppingList,
    items: shoppingList.items.map((i) => (i.id === id ? { ...i, checked: !i.checked } : i)),
    updatedAt: new Date().toISOString(),
  };
  return { ...shoppingList, items: [...shoppingList.items] };
}

// ---------------------------------------------------------------------------
// Onboarding
// ---------------------------------------------------------------------------

export async function isOnboarded(): Promise<boolean> {
  await delay(150);
  return onboarded;
}

export async function completeOnboarding(input: {
  preferences: Preference;
  householdSize: number;
  transportMode: TransportMode;
}): Promise<User> {
  await delay(400);
  preferences = { ...input.preferences };
  user = { ...user, householdSize: input.householdSize, transportMode: input.transportMode };
  onboarded = true;
  return { ...user };
}

// ---------------------------------------------------------------------------
// Backend-läge: sätt EXPO_PUBLIC_API_URL för att växla till riktig backend
// ---------------------------------------------------------------------------

export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? null;
