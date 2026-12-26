export type TransportMode = 'gang' | 'cykel' | 'kollektivtrafik' | 'bil';

export type ThemePreference = 'light' | 'dark' | 'system';

export const THEME_PREFERENCES: ThemePreference[] = ['light', 'dark', 'system'];

export type Language = 'sv' | 'en';

export type LanguagePreference = Language | 'system';

export const LANGUAGE_PREFERENCES: LanguagePreference[] = ['system', 'sv', 'en'];

export type Chain = 'ICA' | 'Hemköp' | 'Coop' | 'Willys' | 'Lidl';

export type PantryCategory =
  | 'mejeri'
  | 'kött'
  | 'fisk'
  | 'grönsaker'
  | 'frukt'
  | 'skafferi'
  | 'bröd'
  | 'övrigt';

export interface User {
  id: string;
  name: string;
  householdSize: number;
  /** Ways the user can get to a store; never empty. */
  transportModes: TransportMode[];
  location: {
    address: string;
    lat: number;
    lng: number;
  };
  createdAt: string;
}

export interface Preference {
  cuisines: string[];
  dislikes: string[];
  allergies: string[];
  dietary: string[];
  budgetPerMealSek: number;
}

export interface PantryItem {
  id: string;
  name: string;
  /** English for demo items. Typed-in items have none and are shown as typed. */
  nameEn?: string;
  quantity: number;
  unit: string;
  category: PantryCategory;
  expiresAt: string; // ISO-datum
  addedAt: string;
}

export interface Store {
  id: string;
  chain: Chain;
  name: string;
  address: string;
  lat: number;
  lng: number;
  travelMinutes: Record<TransportMode, number>;
  cheapestNow: boolean;
}

export interface Product {
  id: string;
  name: string;
  brand: string;
  priceSek: number;
  unit: string;
  category: string;
  storeId: string;
  barcode?: string;
}

export interface RecipeIngredient {
  name: string;
  amount: number;
  unit: string;
  /** Ungefärligt pris i SEK för den angivna mängden (mock-data). */
  estimatedPriceSek: number;
}

export type Difficulty = 'lätt' | 'medel' | 'svår';

export interface RecipeTranslation {
  title: string;
  description: string;
  instructions: string[];
  /** By the Swedish ingredient name. */
  ingredients: Record<string, { name: string; unit: string }>;
}

export interface Recipe {
  /** Display text in other languages. The fields below stay Swedish. */
  translations?: Partial<Record<Exclude<Language, 'sv'>, RecipeTranslation>>;
  id: string;
  title: string;
  description: string;
  /** Platshållare för bild: bakgrundsfärg. */
  imageColor: string;
  servings: number;
  timeMinutes: number;
  difficulty: Difficulty;
  cuisines: string[];
  dietary: string[];
  ingredients: RecipeIngredient[];
  instructions: string[];
  /** Missing when it has not been worked out: never filled in with zeros or a guess. */
  nutrition?: {
    kcalPerServing: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
  };
}

export interface Suggestion {
  id: string;
  recipe: Recipe;
  score: number;
  costPerServingSek: number;
  totalCostSek: number;
  store: Store;
  /** Travel time with the fastest of the user's transport modes. */
  travelMinutes: number;
  travelMode: TransportMode;
  /** Antal skafferivaror som går ut snart och som receptet använder. */
  expiringSoonCount: number;
  missingIngredients: RecipeIngredient[];
  /** Cheeses made with rennet, filled in for vegetarians. */
  rennetCheeses: string[];
}

export interface ShoppingListItem {
  id: string;
  /** Swedish ingredient name, or what the user typed. */
  name: string;
  /** Missing on typed items. */
  amount?: number;
  unit?: string;
  /** Recipes the item is for. */
  recipeIds: string[];
  checked: boolean;
}

export interface ShoppingList {
  id: string;
  items: ShoppingListItem[];
  updatedAt: string;
}
