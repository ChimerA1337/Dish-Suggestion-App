import type { Session, StoredLogin } from '../models/auth';
import {
  PantryItem,
  LanguagePreference,
  Preference,
  Product,
  Recipe,
  ShoppingList,
  ShoppingListItem,
  Store,
  ThemePreference,
  User,
} from '../models/types';

// Repository interfaces: the only way the rest of the app reads or writes data.
// Swap the mock implementations for HTTP ones (EXPO_PUBLIC_API_URL) without
// touching services, view models or views.

/**
 * An optional `id` is the caller's own: adding the same id again changes nothing and returns
 * what is already stored, so a repeated add after a lost answer cannot make a second item.
 */
export type NewPantryItem = Omit<PantryItem, 'id' | 'addedAt'> & { id?: string };

export interface PantryRepository {
  list(): Promise<PantryItem[]>;
  add(item: NewPantryItem): Promise<PantryItem>;
}

export interface RecipeRepository {
  list(): Promise<Recipe[]>;
  get(id: string): Promise<Recipe | undefined>;
}

export interface StoreRepository {
  list(): Promise<Store[]>;
}

export interface ProductRepository {
  list(): Promise<Product[]>;
  findByBarcode(barcode: string): Promise<Product | undefined>;
}

export interface UserRepository {
  getUser(): Promise<User>;
  updateUser(update: Partial<User>): Promise<User>;
  getPreferences(): Promise<Preference>;
  updatePreferences(update: Partial<Preference>): Promise<Preference>;
  isOnboarded(): Promise<boolean>;
  setOnboarded(done: boolean): Promise<void>;
  getThemePreference(): Promise<ThemePreference>;
  setThemePreference(preference: ThemePreference): Promise<void>;
  /** Which first-run tips have been dismissed on this phone. */
  getSeenTips(): Promise<string[]>;
  markTipSeen(id: string): Promise<void>;
  getLanguagePreference(): Promise<LanguagePreference>;
  setLanguagePreference(preference: LanguagePreference): Promise<void>;
}

export interface ShoppingListRepository {
  get(): Promise<ShoppingList>;
  /**
   * Applies a change to the items in one step, so that quick taps cannot overwrite each
   * other. `change` must be pure apart from `newId`.
   */
  update(change: (items: ShoppingListItem[], newId: () => string) => ShoppingListItem[]): Promise<ShoppingList>;
}

export interface Repositories {
  pantry: PantryRepository;
  recipes: RecipeRepository;
  stores: StoreRepository;
  products: ProductRepository;
  user: UserRepository;
  shoppingList: ShoppingListRepository;
}

// ---- Login and account. Only used when login is configured. ----

export interface AuthApi {
  /** Emails a login code. Creates the login if the address is new. */
  requestCode(email: string): Promise<void>;
  verifyCode(email: string, code: string): Promise<Session>;
  /** Throws `sessionEnded` when the token is rejected; anything else leaves it usable. */
  refresh(refreshToken: string): Promise<Session>;
  logout(accessToken: string): Promise<void>;
}

/**
 * Runs a call with the current access token; a call that throws `sessionEnded` is run once
 * more with a new one. Throws `sessionEnded` when the login changed while it ran.
 */
export type Authorized = <T>(call: (accessToken: string) => Promise<T>) => Promise<T>;

/** Our backend's account routes. Throws `sessionEnded` on 401. */
export interface AccountApi {
  create(accessToken: string): Promise<void>;
  /** Everything stored about the user, as JSON text. */
  export(accessToken: string): Promise<string>;
  delete(accessToken: string): Promise<void>;
}

export interface TokenStore {
  get(): Promise<StoredLogin | null>;
  set(login: StoredLogin): Promise<void>;
  clear(): Promise<void>;
}
