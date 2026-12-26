import { Authorized, NewPantryItem } from '../data/repositories';
import {
  LanguagePreference,
  PantryItem,
  Preference,
  Product,
  Recipe,
  RecipeIngredient,
  ShoppingList,
  ShoppingListItem,
  Store,
  Suggestion,
  ThemePreference,
  TransportMode,
  User,
} from '../models/types';

// Service interfaces: the use cases view models depend on. View models only
// ever see these interfaces (through useServices()), never repositories or
// concrete classes.

export interface SuggestionService {
  /** Top suggestions for the current user, best first. */
  getSuggestions(): Promise<Suggestion[]>;
}

export interface PantryService {
  /** Pantry items sorted by expiry, soonest first. */
  list(): Promise<PantryItem[]>;
  add(item: NewPantryItem): Promise<PantryItem>;
  findProductByBarcode(barcode: string): Promise<Product | undefined>;
}

export interface StoreService {
  /** Stores sorted by travel time with the fastest of the user's transport modes. */
  listByTravelTime(): Promise<{ stores: Store[]; transportModes: TransportMode[] }>;
}

export interface RecipeService {
  list(): Promise<Recipe[]>;
  get(id: string): Promise<Recipe | undefined>;
}

/** A ticked list item on its way into the pantry. */
export type PantryEntry = NewPantryItem & { listItemId: string };

export interface ShoppingListService {
  get(): Promise<ShoppingList>;
  addMissingFromSuggestion(suggestion: Suggestion): Promise<ShoppingList>;
  addRecipeIngredients(recipe: Recipe, ingredients: RecipeIngredient[]): Promise<ShoppingList>;
  addByName(name: string): Promise<ShoppingList>;
  setChecked(id: string, checked: boolean): Promise<ShoppingList>;
  remove(id: string): Promise<ShoppingList>;
  /** Undoes `remove`: puts the item back at its old position. */
  restore(item: ShoppingListItem, index: number): Promise<ShoppingList>;
  clearChecked(): Promise<ShoppingList>;
  /**
   * Saves each entry to the pantry and takes its list item off the list only once that has
   * worked. Stops at the first failure: what is left is still on the list. Every entry gets an id
   * made from its list item, so doing it again after a failure never adds a second one. `list` is
   * null when the list itself could not be read afterwards (then `failed` is true too).
   */
  moveToPantry(entries: PantryEntry[]): Promise<{ list: ShoppingList | null; failed: boolean }>;
}

export interface OnboardingInput {
  preferences: Preference;
  householdSize: number;
  transportModes: TransportMode[];
}

export interface ProfileUpdate extends Preference {
  householdSize: number;
  transportModes: TransportMode[];
}

export interface ProfileService {
  getProfile(): Promise<{ user: User; preferences: Preference }>;
  /** Writes only the fields given. */
  saveProfile(update: Partial<ProfileUpdate>): Promise<void>;
  /** Whether a save is under way, so that stored preferences may be about to change. */
  isSaving(): boolean;
  /** Calls `listener` when a save starts and when it ends. Returns the unsubscribe. */
  subscribe(listener: () => void): () => void;
  isOnboarded(): Promise<boolean>;
  completeOnboarding(input: OnboardingInput): Promise<User>;
}

export interface ThemeService {
  getPreference(): Promise<ThemePreference>;
  setPreference(preference: ThemePreference): Promise<void>;
}

export interface LanguageService {
  getPreference(): Promise<LanguagePreference>;
  setPreference(preference: LanguagePreference): Promise<void>;
}

/** First-run tips: each is shown until it is dismissed. Belongs to the phone, not the person. */
export interface TipService {
  isSeen(id: string): Promise<boolean>;
  markSeen(id: string): Promise<void>;
}

export interface AuthState {
  status: 'loading' | 'signedOut' | 'signedIn';
  email?: string;
  /** Why the user was signed out without asking to be. */
  notice?: 'sessionEnded' | 'accountGone';
}

/** Every method throws `AuthError`. */
export interface AuthService {
  state(): AuthState;
  subscribe(listener: () => void): () => void;
  restore(): Promise<void>;
  requestCode(email: string): Promise<void>;
  /** Verifies the code and creates the account if it does not exist. */
  signIn(email: string, code: string): Promise<void>;
  /** The login screen was left or the address changed: forget any half finished login. */
  abandonSignIn(): void;
  signOut(): Promise<void>;
  exportData(): Promise<string>;
  /** For the HTTP repositories. */
  authorized: Authorized;
  /** `code` is a new one, sent with `requestCode` to the signed-in address. */
  deleteAccount(code: string): Promise<void>;
}

export type StorageStatus = 'ok' | 'readOnly' | 'writeFailing';

export interface StorageStatusSource {
  get(): StorageStatus;
  subscribe(listener: () => void): () => void;
}

export interface Services {
  /** Null when login is not configured: then the app shows no login at all. */
  auth: AuthService | null;
  /**
   * Services with no user data, for after a sign-out: nothing held or still on its way from
   * the last user can reach them. Theme and language, which belong to the phone, stay.
   */
  forNextUser?: () => Services;
  /** Whose data these services hold: 'device', 'trial', 'account:<address>', or null for nobody yet. */
  owner: string | null;
  /** Services for someone who has signed in or chosen to try the app: their saved data is read. */
  forOwner?: (owner: string) => Services;
  /** Whether saving on the phone works; absent when nothing is saved there. */
  storageStatus?: StorageStatusSource;
  suggestions: SuggestionService;
  pantry: PantryService;
  stores: StoreService;
  recipes: RecipeService;
  shoppingList: ShoppingListService;
  profile: ProfileService;
  theme: ThemeService;
  language: LanguageService;
  tips: TipService;
}
