import { Repositories } from '../data/repositories';
import { sortByExpiry } from '../models/pantry';
import { rankSuggestions } from '../models/scoring';
import { fastestTravel } from '../models/transport';
import {
  LanguageService,
  PantryService,
  ProfileService,
  RecipeService,
  Services,
  ShoppingListService,
  StoreService,
  SuggestionService,
  ThemeService,
} from './types';

/** Store used for recipe-detail shopping until per-ingredient store matching lands. */
export const DEFAULT_SHOPPING_STORE_ID = 'store-willys-sodermalm';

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
  return {
    get: () => repos.shoppingList.get(),
    addMissingFromSuggestion(suggestion) {
      return repos.shoppingList.addItems(
        suggestion.missingIngredients.map((ing) => ({
          // Stored in Swedish whatever the display language.
          name: `${ing.name} ${ing.amount} ${ing.unit}`,
          priceSek: 0,
          storeId: suggestion.store.id,
          recipeTitle: suggestion.recipe.title,
        })),
      );
    },
    addRecipeIngredients(recipe, ingredients) {
      return repos.shoppingList.addItems(
        ingredients.map((ing) => ({
          name: `${ing.amount} ${ing.unit} ${ing.name}`,
          priceSek: ing.estimatedPriceSek,
          storeId: DEFAULT_SHOPPING_STORE_ID,
          recipeTitle: recipe.title,
        })),
      );
    },
    toggleItem: (id) => repos.shoppingList.toggleItem(id),
  };
}

export function createProfileService(repos: Repositories): ProfileService {
  return {
    async getProfile() {
      const [user, preferences] = await Promise.all([repos.user.getUser(), repos.user.getPreferences()]);
      return { user, preferences };
    },
    async saveProfile(update) {
      const { householdSize, transportModes, ...preferences } = update;
      if (Object.keys(preferences).length > 0) await repos.user.updatePreferences(preferences);
      const user = {
        ...(householdSize !== undefined && { householdSize }),
        ...(transportModes && { transportModes }),
      };
      if (Object.keys(user).length > 0) await repos.user.updateUser(user);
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

/** Composition root for services: wires every use case to the given repositories. */
export function createServices(repos: Repositories): Services {
  return {
    suggestions: createSuggestionService(repos),
    pantry: createPantryService(repos),
    stores: createStoreService(repos),
    recipes: createRecipeService(repos),
    shoppingList: createShoppingListService(repos),
    profile: createProfileService(repos),
    theme: createThemeService(repos),
    language: createLanguageService(repos),
  };
}
