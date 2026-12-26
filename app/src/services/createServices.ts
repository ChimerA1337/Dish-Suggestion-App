import { Repositories } from '../data/repositories';
import { sortByExpiry } from '../models/pantry';
import { rankSuggestions } from '../models/scoring';
import { addToList, restoreAt } from '../models/shoppingList';
import { fastestTravel } from '../models/transport';
import { RecipeIngredient } from '../models/types';
import { pantryIdForListItem } from '../models/uuid';
import {
  LanguageService,
  PantryService,
  AuthService,
  ProfileService,
  RecipeService,
  Services,
  ShoppingListService,
  StoreService,
  SuggestionService,
  ThemeService,
  TipService,
  StorageStatusSource,
} from './types';

export function createSuggestionService(repos: Repositories): SuggestionService {
  return {
    async getSuggestions() {
      const [recipes, pantry, preferences, user, stores, products] = await Promise.all([
        repos.recipes.list(),
        repos.pantry.list(),
        repos.user.getPreferences(),
        repos.user.getUser(),
        repos.stores.list(),
        repos.products.list(),
      ]);
      return rankSuggestions(recipes, {
        pantry,
        preferences,
        transportModes: user.transportModes,
        stores,
        products,
      });
    },
  };
}

export function createPantryService(repos: Repositories): PantryService {
  return {
    async list() {
      return sortByExpiry(await repos.pantry.list());
    },
    add: (item) => repos.pantry.add(item),
    findProductByBarcode: (barcode) => repos.products.findByBarcode(barcode),
  };
}

export function createStoreService(repos: Repositories): StoreService {
  return {
    async listByTravelTime() {
      const [stores, user] = await Promise.all([repos.stores.list(), repos.user.getUser()]);
      const { transportModes } = user;
      const sorted = [...stores].sort(
        (a, b) => fastestTravel(a, transportModes).minutes - fastestTravel(b, transportModes).minutes,
      );
      return { stores: sorted, transportModes };
    },
  };
}

export function createRecipeService(repos: Repositories): RecipeService {
  return {
    list: () => repos.recipes.list(),
    get: (id) => repos.recipes.get(id),
  };
}

export function createShoppingListService(repos: Repositories): ShoppingListService {
  const list = repos.shoppingList;
  // Ingredients are stored as they are, in Swedish; the view translates.
  const add = (ingredients: RecipeIngredient[], recipeId: string) =>
    list.update((items, newId) =>
      addToList(
        items,
        ingredients.map(({ name, amount, unit }) => ({ name, amount, unit, recipeId })),
        newId,
      ),
    );
  return {
    get: () => list.get(),
    addMissingFromSuggestion: (suggestion) => add(suggestion.missingIngredients, suggestion.recipe.id),
    addRecipeIngredients: (recipe, ingredients) => add(ingredients, recipe.id),
    addByName: (name) => list.update((items, newId) => addToList(items, [{ name: name.trim() }], newId)),
    setChecked: (id, checked) => list.update((items) => items.map((i) => (i.id === id ? { ...i, checked } : i))),
    remove: (id) => list.update((items) => items.filter((i) => i.id !== id)),
    restore: (item, index) => list.update((items) => restoreAt(items, item, index)),
    clearChecked: () => list.update((items) => items.filter((i) => !i.checked)),
    async moveToPantry(entries) {
      let failed = false;
      try {
        for (const { listItemId, ...item } of entries) {
          try {
            // The same list item always gives the same pantry id: a repeat is a no-op.
            await repos.pantry.add({ ...item, id: pantryIdForListItem(listItemId) });
            await list.update((items) => items.filter((i) => i.id !== listItemId));
          } catch {
            failed = true;
            break;
          }
        }
      } catch {
        failed = true;
      }
      try {
        return { list: await list.get(), failed };
      } catch {
        return { list: null, failed: true };
      }
    },
  };
}

export function createProfileService(repos: Repositories): ProfileService {
  const listeners = new Set<() => void>();
  let saving = 0;
  const notify = () => listeners.forEach((listener) => listener());
  return {
    isSaving: () => saving > 0,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    async getProfile() {
      const [user, preferences] = await Promise.all([repos.user.getUser(), repos.user.getPreferences()]);
      return { user, preferences };
    },
    async saveProfile(update) {
      saving++;
      notify();
      try {
        const { householdSize, transportModes, ...preferences } = update;
        if (Object.keys(preferences).length > 0) await repos.user.updatePreferences(preferences);
        const user = {
          ...(householdSize !== undefined && { householdSize }),
          ...(transportModes && { transportModes }),
        };
        if (Object.keys(user).length > 0) await repos.user.updateUser(user);
      } finally {
        saving--;
        notify();
      }
    },
    isOnboarded: () => repos.user.isOnboarded(),
    async completeOnboarding(input) {
      await repos.user.updatePreferences({ ...input.preferences });
      const user = await repos.user.updateUser({
        householdSize: input.householdSize,
        transportModes: input.transportModes,
      });
      await repos.user.setOnboarded(true);
      return user;
    },
  };
}

export function createThemeService(repos: Repositories): ThemeService {
  return {
    getPreference: () => repos.user.getThemePreference(),
    setPreference: (preference) => repos.user.setThemePreference(preference),
  };
}

export function createLanguageService(repos: Repositories): LanguageService {
  return {
    getPreference: () => repos.user.getLanguagePreference(),
    setPreference: (preference) => repos.user.setLanguagePreference(preference),
  };
}

export function createTipService(repos: Repositories): TipService {
  return {
    async isSeen(id) {
      return (await repos.user.getSeenTips()).includes(id);
    },
    markSeen: (id) => repos.user.markTipSeen(id),
  };
}

/** What the app needs when it has a login. */
export interface Account {
  auth: AuthService;
  /**
   * Repositories for whoever has the phone: `null` is nobody yet (nothing read, nothing saved);
   * otherwise an owner, whose saved data is used and anyone else's is not.
   */
  repositoriesFor: (owner: string | null) => Repositories;
  storageStatus?: StorageStatusSource;
  /** Removes what is stored for the last user. */
  clearStored: () => Promise<void>;
}

/** Composition root for services: wires every use case to the given repositories. */
export function createServices(
  repos: Repositories,
  account?: Account | null,
  device: Pick<Services, 'theme' | 'language' | 'tips'> = {
    theme: createThemeService(repos),
    language: createLanguageService(repos),
    tips: createTipService(repos),
  },
  owner: string | null = 'device',
): Services {
  return {
    auth: account?.auth ?? null,
    owner,
    ...(account?.storageStatus && { storageStatus: account.storageStatus }),
    ...(account && {
      forNextUser: () => {
        void account.clearStored();
        return createServices(account.repositoriesFor(null), account, device, null);
      },
      forOwner: (next: string) => createServices(account.repositoriesFor(next), account, device, next),
    }),
    suggestions: createSuggestionService(repos),
    pantry: createPantryService(repos),
    stores: createStoreService(repos),
    recipes: createRecipeService(repos),
    shoppingList: createShoppingListService(repos),
    profile: createProfileService(repos),
    theme: device.theme,
    language: device.language,
    tips: device.tips,
  };
}
