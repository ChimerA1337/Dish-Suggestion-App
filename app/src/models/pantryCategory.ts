import data from './pantryCategories.json';
import { key } from './restrictions';
import type { PantryCategory } from './types';

// Generated from matching/ingredients.json (python -m matching.export_restrictions).
const categories = new Map(
  Object.entries(data).flatMap(([category, names]) =>
    names.map((name): [string, PantryCategory] => [name, category as PantryCategory]),
  ),
);

/**
 * The category of a food, for its suggested expiry date. Undefined when the exact name is
 * unknown or unsure: let the user choose, never fall back to a category.
 */
export const pantryCategoryOf = (name: string): PantryCategory | undefined => categories.get(key(name));
