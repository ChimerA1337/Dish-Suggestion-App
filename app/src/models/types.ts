export type TransportMode = 'gang' | 'cykel' | 'kollektivtrafik' | 'bil';

export const TRANSPORT_LABELS: Record<TransportMode, string> = {
  gang: 'Till fots',
  cykel: 'Cykel',
  kollektivtrafik: 'Kollektivtrafik',
  bil: 'Bil',
};

export type ThemePreference = 'light' | 'dark' | 'system';

export const THEME_PREFERENCES: ThemePreference[] = ['light', 'dark', 'system'];

export const THEME_LABELS: Record<ThemePreference, string> = {
  light: 'Ljust',
  dark: 'Mörkt',
  system: 'Systemets',
};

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

export const PANTRY_CATEGORY_LABELS: Record<PantryCategory, string> = {
  mejeri: 'Mejeri',
  kött: 'Kött & fågel',
  fisk: 'Fisk & skaldjur',
  grönsaker: 'Grönsaker',
  frukt: 'Frukt & bär',
  skafferi: 'Skafferi',
  bröd: 'Bröd',
  övrigt: 'Övrigt',
};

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

export interface Recipe {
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
  nutrition: {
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
  missingIngredients: string[];
  /** Cheeses made with rennet, filled in for vegetarians. */
  rennetCheeses: string[];
}

export interface ShoppingListItem {
  id: string;
  name: string;
  priceSek: number;
  storeId: string;
  recipeTitle?: string;
  checked: boolean;
}

export interface ShoppingList {
  id: string;
  items: ShoppingListItem[];
  updatedAt: string;
}
