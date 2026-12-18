import { ShoppingListItem } from './types';

/** An item about to go on the list. Typed items have only a name. */
export interface ShoppingAddition {
  name: string;
  amount?: number;
  unit?: string;
  recipeId?: string;
}

const round = (amount: number) => Math.round(amount * 100) / 100;
const sameLine = (item: ShoppingListItem, add: ShoppingAddition) =>
  !item.checked && item.unit === add.unit && item.name.toLowerCase() === add.name.toLowerCase();

/**
 * Adds to the list. The same ingredient in the same unit becomes one line with the amounts
 * added together. Ticked lines are already bought, so they never take new amounts.
 */
export function addToList(
  items: ShoppingListItem[],
  additions: ShoppingAddition[],
  newId: () => string,
): ShoppingListItem[] {
  return additions.reduce((list, add) => {
    const { recipeId, ...fields } = add;
    const match = list.find((item) => sameLine(item, add));
    if (!match) {
      return [...list, { ...fields, id: newId(), checked: false, recipeIds: recipeId ? [recipeId] : [] }];
    }
    return list.map((item) =>
      item === match
        ? {
            ...item,
            amount: item.amount === undefined ? undefined : round(item.amount + (add.amount ?? 0)),
            recipeIds: recipeId ? [...new Set([...item.recipeIds, recipeId])] : item.recipeIds,
          }
        : item,
    );
  }, items);
}

/** What is left to buy first, ticked items at the bottom, otherwise in the order added. */
export const sortForShopping = (items: ShoppingListItem[]) => [
  ...items.filter((i) => !i.checked),
  ...items.filter((i) => i.checked),
];

/** Puts a removed item back where it was. */
export const restoreAt = (items: ShoppingListItem[], item: ShoppingListItem, index: number) => [
  ...items.slice(0, index),
  item,
  ...items.slice(index),
];
