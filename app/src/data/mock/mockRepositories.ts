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
import { DeviceDataHandle, UserDataHandle } from '../local/localStorage';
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
  seenTips?: string[];
}

/** A phone nobody has used: nothing about a user, and the allergy questions not answered. */
export const EMPTY_SEED: MockSeed = {
  pantry: [],
  user: { ...DEMO_USER, id: 'user-new', name: '' },
  preferences: { ...DEMO_PREFERENCES, cuisines: [], dislikes: [], allergies: [], dietary: [] },
  onboarded: false,
};

export interface MockOptions {
  /** Artificial latency multiplier; 0 in tests. */
  latency?: number;
  /**
   * Keep the data on the phone. The first start uses the seed; after that only what was
   * saved. Saved data that cannot be read is dropped and the phone starts empty, with the
   * allergy questions not answered.
   */
  persist?: { user: UserDataHandle; device: DeviceDataHandle; startOver?: boolean };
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
  const seenTips = new Set(seed.seenTips ?? []);
  let shoppingList: ShoppingList = { id: 'list-demo', items: [], updatedAt: new Date().toISOString() };

  let idCounter = 1000;
  const nextId = (prefix: string) => `${prefix}-${idCounter++}`;
  const copyList = (): ShoppingList => ({ ...shoppingList, items: [...shoppingList.items] });

  const repos: Repositories = {
    pantry: {
      async list() {
        await delay(250);
        return [...pantry];
      },
      async add(item) {
        await delay(300);
        const existing = item.id ? pantry.find((p) => p.id === item.id) : undefined;
        if (existing) return existing;
        const created: PantryItem = { ...item, id: item.id ?? nextId('pan'), addedAt: new Date().toISOString() };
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
      async getSeenTips() {
        return [...seenTips];
      },
      async markTipSeen(id) {
        seenTips.add(id);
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
      async update(change) {
        await delay(150);
        shoppingList = {
          ...shoppingList,
          items: change(shoppingList.items, () => nextId('shop')),
          updatedAt: new Date().toISOString(),
        };
        return copyList();
      },
    },
  };

  const persist = options.persist;
  if (!persist) return repos;

  const snapshotUser = () =>
    JSON.stringify({
      version: 1,
      pantry,
      user,
      preferences,
      onboarded,
      shoppingList,
      idCounter,
    });
  const snapshotDevice = () =>
    JSON.stringify({ version: 1, theme: themePreference, language: languagePreference, seenTips: [...seenTips] });
  let savedUser = '';
  let savedDevice = '';

  const ready = (async () => {
    const [u, d] = await Promise.all([
      // Someone new: what was saved for the last person is never read, and is written over.
      persist.startOver ? Promise.resolve({ kind: 'damaged' as const }) : persist.user.load(),
      persist.device.load(),
    ]);
    if (u.kind === 'saved') {
      ({ pantry, user, preferences, onboarded, shoppingList, idCounter } = u.data);
    } else if (u.kind === 'damaged') {
      pantry = [];
      user = { ...EMPTY_SEED.user! };
      preferences = { ...EMPTY_SEED.preferences! };
      onboarded = false;
      shoppingList = { id: 'list-demo', items: [], updatedAt: new Date().toISOString() };
    }
    if (d.kind === 'saved') {
      themePreference = d.data.theme;
      languagePreference = d.data.language;
      seenTips.clear();
      d.data.seenTips.forEach((id) => seenTips.add(id));
    } else if (d.kind === 'damaged') {
      themePreference = 'system';
      languagePreference = 'system';
      seenTips.clear();
    }
    await save();
  })();

  /** Writes what changed; a failed write is tried again with the next change. */
  async function save() {
    const userText = snapshotUser();
    const deviceText = snapshotDevice();
    try {
      if (userText !== savedUser) {
        savedUser = userText;
        await persist!.user.save(JSON.parse(userText));
      }
    } catch {
      savedUser = '';
    }
    try {
      if (deviceText !== savedDevice) {
        savedDevice = deviceText;
        await persist!.device.save(JSON.parse(deviceText));
      }
    } catch {
      savedDevice = '';
    }
  }

  // Every call waits for the saved data, and saves what it changed before it answers.
  const wrap = <G extends object>(group: G): G =>
    Object.fromEntries(
      Object.entries(group).map(([name, fn]) => [
        name,
        async (...args: unknown[]) => {
          await ready;
          const result = await (fn as (...a: unknown[]) => unknown)(...args);
          await save();
          return result;
        },
      ]),
    ) as G;
  return {
    pantry: wrap(repos.pantry),
    recipes: wrap(repos.recipes),
    stores: wrap(repos.stores),
    products: wrap(repos.products),
    user: wrap(repos.user),
    shoppingList: wrap(repos.shoppingList),
  };
}
