import { PANTRY_CATEGORIES } from '../../models/pantry';
import { LANGUAGE_PREFERENCES, PantryItem, Preference, ShoppingList, THEME_PREFERENCES, User } from '../../models/types';
import type { LanguagePreference, ThemePreference } from '../../models/types';

/** What AsyncStorage offers, and all this file needs from it. */
export interface KeyValueStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

/** The person's data on this phone. One document, so that a write is all or nothing. */
export interface UserData {
  version: 2;
  /** Whose it is: 'device' (no login in this build), 'trial', or 'account:<address>'. Data of someone else is never used. */
  owner: string;
  pantry: PantryItem[];
  user: User;
  preferences: Preference;
  onboarded: boolean;
  shoppingList: ShoppingList;
  /** For the ids made here, so that none is made twice after a restart. */
  idCounter: number;
}

/** What belongs to the phone and not the person: it stays when someone signs out. */
export interface DeviceData {
  version: 1;
  theme: ThemePreference;
  language: LanguagePreference;
  seenTips: string[];
}

/** 'readOnly': what is on the phone could not be read or is newer, so nothing is saved. 'writeFailing': saving fails. */
export type StorageStatus = 'ok' | 'readOnly' | 'writeFailing';

export type Loaded<T> =
  /** Never saved: the very first start. */
  | { kind: 'none' }
  | { kind: 'saved'; data: T }
  /** There, but not readable as any version we know. Nothing of it is used; a copy is kept. */
  | { kind: 'damaged'; raw: string }
  /** Written by a newer version of the app: left exactly as it is. */
  | { kind: 'newer' }
  /** Someone else's: never used, and written over. */
  | { kind: 'foreign' }
  /** The phone would not give it to us (even after a retry). The disk is left as it is. */
  | { kind: 'unreadable' };

const USER_KEY = 'dish.userData';
const DEVICE_KEY = 'dish.device';

// --- reading: all of it or none of it ---------------------------------------------------------

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const isString = (value: unknown): value is string => typeof value === 'string';
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const isStrings = (value: unknown): value is string[] => Array.isArray(value) && value.every(isString);
const isDate = (value: unknown): value is string => isString(value) && !Number.isNaN(Date.parse(value));
const TRANSPORT = ['gang', 'cykel', 'kollektivtrafik', 'bil'];

function validPantryItem(value: unknown): value is PantryItem {
  return (
    isObject(value) &&
    isString(value.id) &&
    isString(value.name) &&
    value.name.length > 0 &&
    (value.nameEn === undefined || isString(value.nameEn)) &&
    isNumber(value.quantity) &&
    value.quantity > 0 &&
    isString(value.unit) &&
    PANTRY_CATEGORIES.includes(value.category as never) &&
    isDate(value.expiresAt) &&
    isDate(value.addedAt)
  );
}

function validUser(value: unknown): value is User {
  return (
    isObject(value) &&
    isString(value.id) &&
    isString(value.name) &&
    isNumber(value.householdSize) &&
    Number.isInteger(value.householdSize) &&
    value.householdSize >= 1 &&
    value.householdSize <= 8 &&
    Array.isArray(value.transportModes) &&
    value.transportModes.length > 0 &&
    value.transportModes.every((m) => TRANSPORT.includes(m as string)) &&
    isObject(value.location) &&
    isString(value.location.address) &&
    isNumber(value.location.lat) &&
    isNumber(value.location.lng) &&
    isString(value.createdAt)
  );
}

function validPreferences(value: unknown): value is Preference {
  return (
    isObject(value) &&
    isStrings(value.cuisines) &&
    isStrings(value.dislikes) &&
    isStrings(value.allergies) &&
    isStrings(value.dietary) &&
    isNumber(value.budgetPerMealSek) &&
    value.budgetPerMealSek >= 0
  );
}

function validList(value: unknown): value is ShoppingList {
  return (
    isObject(value) &&
    isString(value.id) &&
    isDate(value.updatedAt) &&
    Array.isArray(value.items) &&
    value.items.every(
      (item) =>
        isObject(item) &&
        isString(item.id) &&
        isString(item.name) &&
        isStrings(item.recipeIds) &&
        typeof item.checked === 'boolean' &&
        (item.amount === undefined || (isNumber(item.amount) && item.amount > 0)) &&
        (item.unit === undefined || isString(item.unit)),
    )
  );
}

export function parseUserData(raw: string): UserData | null {
  try {
    const data: unknown = JSON.parse(raw);
    if (
      isObject(data) &&
      data.version === 2 &&
      isString(data.owner) &&
      data.owner.length > 0 &&
      Array.isArray(data.pantry) &&
      data.pantry.every(validPantryItem) &&
      validUser(data.user) &&
      validPreferences(data.preferences) &&
      typeof data.onboarded === 'boolean' &&
      validList(data.shoppingList) &&
      isNumber(data.idCounter)
    ) {
      return data as unknown as UserData;
    }
  } catch {
    // Not JSON.
  }
  return null;
}

/** True for a document some later version of the app wrote. */
export function isNewerVersion(raw: string): boolean {
  try {
    const data: unknown = JSON.parse(raw);
    return isObject(data) && isNumber(data.version) && data.version > 2;
  } catch {
    return false;
  }
}

export function parseDeviceData(raw: string): DeviceData | null {
  try {
    const data: unknown = JSON.parse(raw);
    if (
      isObject(data) &&
      data.version === 1 &&
      THEME_PREFERENCES.includes(data.theme as ThemePreference) &&
      LANGUAGE_PREFERENCES.includes(data.language as LanguagePreference) &&
      isStrings(data.seenTips)
    ) {
      return data as unknown as DeviceData;
    }
  } catch {
    // Not JSON.
  }
  return null;
}

// --- writing: one at a time, newest last ----------------------------------------------------

export interface UserDataHandle {
  /** Null for a session nobody has claimed yet: it reads nothing and saves nothing. */
  owner: string | null;
  load(): Promise<Loaded<UserData>>;
  /** Queued behind earlier writes. Does nothing once another session has taken over. */
  save(data: UserData): Promise<void>;
  /** Keeps what could not be read, under another key, before it is written over. */
  keepDamaged(raw: string): Promise<void>;
}

export interface DeviceDataHandle {
  load(): Promise<Loaded<DeviceData>>;
  save(data: DeviceData): Promise<void>;
}

export function createLocalStorage(kv: KeyValueStore) {
  // Every write goes through this queue: they cannot overtake each other, and each one
  // replaces the whole document, so a stop half way leaves the old one or the new one.
  let queue: Promise<void> = Promise.resolve();
  const enqueue = (job: () => Promise<void>): Promise<void> => {
    const run = queue.then(job);
    queue = run.catch(() => {});
    return run;
  };
  const read = async <T>(
    key: string,
    parse: (raw: string) => T | null,
    newer: (raw: string) => boolean = () => false,
  ): Promise<Loaded<T>> => {
    await queue;
    let raw: string | null | undefined;
    // A read that fails is tried once more; after that the disk is left alone.
    for (let attempt = 0; attempt < 2 && raw === undefined; attempt++) {
      try {
        raw = await kv.getItem(key);
      } catch {
        raw = undefined;
      }
    }
    if (raw === undefined) return { kind: 'unreadable' };
    if (raw === null) return { kind: 'none' };
    const data = parse(raw);
    if (data) return { kind: 'saved', data };
    return newer(raw) ? { kind: 'newer' } : { kind: 'damaged', raw };
  };

  let currentUser: object | null = null;

  return {
    /**
     * The user data for one session. A later call replaces it: whatever the older handle
     * still has on its way is dropped, so that the last person's data cannot come back
     * over the next person's.
     */
    openUserData(owner: string | null): UserDataHandle {
      const handle: UserDataHandle = {
        owner,
        load: async () => {
          if (owner === null) return { kind: 'none' };
          const loaded = await read(USER_KEY, parseUserData, isNewerVersion);
          return loaded.kind === 'saved' && loaded.data.owner !== owner ? { kind: 'foreign' } : loaded;
        },
        save: (data) => {
          if (currentUser !== handle || owner === null) return Promise.resolve();
          const text = JSON.stringify(data);
          return enqueue(async () => {
            if (currentUser === handle) await kv.setItem(USER_KEY, text);
          });
        },
        keepDamaged: (raw) => enqueue(() => kv.setItem(USER_KEY + '.damaged', raw)),
      };
      currentUser = handle;
      return handle;
    },
    /** A sign-out or a delete: the stored user data goes, and nothing on its way can bring it back. */
    clearUserData(): Promise<void> {
      currentUser = {};
      return enqueue(async () => {
        await kv.removeItem(USER_KEY);
        await kv.removeItem(USER_KEY + '.damaged');
      });
    },
    deviceData(): DeviceDataHandle {
      return {
        load: () => read(DEVICE_KEY, parseDeviceData),
        save: (data) => enqueue(() => kv.setItem(DEVICE_KEY, JSON.stringify(data))),
      };
    },
  };
}

export type LocalStorage = ReturnType<typeof createLocalStorage>;
