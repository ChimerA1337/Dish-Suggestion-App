import { daysUntil } from '../utils';
import { PantryCategory, PantryItem, PANTRY_CATEGORY_LABELS } from './types';

/** Smart förval för hållbarhet per kategori (dagar). */
export const SMART_DEFAULT_DAYS: Record<PantryCategory, number> = {
  mejeri: 7,
  kött: 3,
  fisk: 2,
  grönsaker: 5,
  frukt: 4,
  skafferi: 180,
  bröd: 3,
  övrigt: 30,
};

export const PANTRY_CATEGORIES = Object.keys(PANTRY_CATEGORY_LABELS) as PantryCategory[];

export const PANTRY_UNITS = ['st', 'g', 'kg', 'ml', 'l', 'dl', 'msk', 'tsk', 'påse', 'burk', 'förp'];

/** Sorterar skafferivaror så att det som går ut först hamnar överst. */
export function sortByExpiry(items: PantryItem[]): PantryItem[] {
  return [...items].sort((a, b) => daysUntil(a.expiresAt) - daysUntil(b.expiresAt));
}
