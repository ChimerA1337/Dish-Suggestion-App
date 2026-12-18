import {
  LanguagePreference,
  PantryItem,
  Preference,
  Product,
  Recipe,
  ShoppingList,
  Store,
  ThemePreference,
  User,
} from '../../models/types';
import { Repositories } from '../repositories';
import {
  DEMO_PANTRY,
  DEMO_PREFERENCES,
  DEMO_USER,
  PRODUCTS,
  RECIPES,
  STORES,
} from './mockData';

export interface MockSeed {
  pantry?: PantryItem[];
  recipes?: Recipe[];
  stores?: Store[];
  products?: Product[];
  user?: User;
  preferences?: Preference;
  onboarded?: boolean;
  themePreference?: ThemePreference;
  languagePreference?: LanguagePreference;
}

export interface MockOptions {
  /** Artificial latency multiplier; 0 in tests. */
  latency?: number;
}

/**
 * In-memory repositories backed by Swedish demo data. Each call to this
 * factory gets its own isolated state, so tests never leak into each other.
 */
export function createMockRepositories(seed: MockSeed = {}, options: MockOptions = {}): Repositories {
  const latency = options.latency ?? 1;
  const delay = (ms: number) =>
    latency > 0 ? new Promise<void>((resolve) => setTimeout(resolve, ms * latency)) : Promise.resolve();

  let pantry: PantryItem[] = [...(seed.pantry ?? DEMO_PANTRY)];
  const recipes: Recipe[] = seed.recipes ?? RECIPES;
  const stores: Store[] = seed.stores ?? STORES;
  const products: Product[] = seed.products ?? PRODUCTS;
  let user: User = { ...(seed.user ?? DEMO_USER) };
  let preferences: Preference = { ...(seed.preferences ?? DEMO_PREFERENCES) };
  let onboarded = seed.onboarded ?? false;
  let themePreference: ThemePreference = seed.themePreference ?? 'system';
  let languagePreference: LanguagePreference = seed.languagePreference ?? 'system';
  let shoppingList: ShoppingList = { id: 'list-demo', items: [], updatedAt: new Date().toISOString() };

  let idCounter = 1000;
  const nextId = (prefix: string) => `${prefix}-${idCounter++}`;
  const copyList = (): ShoppingList => ({ ...shoppingList, items: [...shoppingList.items] });

  return {
    pantry: {
      async list() {
        await delay(250);
        return [...pantry];
      },
      async add(item) {
        await delay(300);
        const created: PantryItem = { ...item, id: nextId('pan'), addedAt: new Date().toISOString() };
        pantry = [...pantry, created];
        return created;
      },
    },
    recipes: {
      async list() {
        await delay(300);
        return [...recipes];
      },
      async get(id) {
        await delay(250);
        return recipes.find((r) => r.id === id);
      },
    },
    stores: {
      async list() {
        await delay(300);
        return [...stores];
      },
    },
    products: {
      async list() {
        await delay(100);
        return [...products];
      },
      async findByBarcode(barcode) {
        return products.find((p) => p.barcode === barcode);
      },
    },
    user: {
      async getUser() {
        await delay(200);
        return { ...user };
      },
      async updateUser(update) {
        await delay(300);
        user = { ...user, ...update };
        return { ...user };
      },
      async getPreferences() {
        await delay(200);
        return { ...preferences };
      },
      async updatePreferences(update) {
        await delay(300);
        preferences = { ...preferences, ...update };
        return { ...preferences };
      },
      async isOnboarded() {
        await delay(150);
        return onboarded;
      },
      async setOnboarded(done) {
        onboarded = done;
      },
      async getThemePreference() {
        await delay(100);
        return themePreference;
      },
      async setThemePreference(preference) {
        themePreference = preference;
      },
      async getLanguagePreference() {
        await delay(100);
        return languagePreference;
      },
      async setLanguagePreference(preference) {
        languagePreference = preference;
      },
    },
    shoppingList: {
      async get() {
        await delay(250);
        return copyList();
      },
      async addItems(items) {
        await delay(300);
        const created = items.map((i) => ({ ...i, id: nextId('shop'), checked: false }));
        shoppingList = { ...shoppingList, items: [...shoppingList.items, ...created], updatedAt: new Date().toISOString() };
        return copyList();
      },
      async toggleItem(id) {
        await delay(150);
        shoppingList = {
          ...shoppingList,
          items: shoppingList.items.map((i) => (i.id === id ? { ...i, checked: !i.checked } : i)),
          updatedAt: new Date().toISOString(),
        };
        return copyList();
      },
    },
  };
}
