import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useServices } from '../di/ServicesContext';
import { SMART_DEFAULT_DAYS } from '../models/pantry';
import { pantryCategoryOf } from '../models/pantryCategory';
import { sortForShopping } from '../models/shoppingList';
import { PantryCategory, Recipe, ShoppingList, ShoppingListItem } from '../models/types';
import { daysFromNow } from '../utils';

export interface ShoppingRow {
  item: ShoppingListItem;
  /** The recipes it is for, for their names in the user's language. */
  recipes: Recipe[];
}

/** A ticked item, as it will go into the pantry, for a last look. */
export interface PantryDraft {
  item: ShoppingListItem;
  /** Null until the user has chosen, when the name is not known. */
  category: PantryCategory | null;
  /** The suggested date, from the category. Null with no category: nothing is made up. */
  expiresAt: string | null;
}

const draftFor = (item: ShoppingListItem, category: PantryCategory | null): PantryDraft => ({
  item,
  category,
  expiresAt: category && daysFromNow(SMART_DEFAULT_DAYS[category]),
});

export function useShoppingListViewModel() {
  const { shoppingList, recipes: recipeService } = useServices();
  const [items, setItems] = useState<ShoppingListItem[]>([]);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState('');
  const [removed, setRemoved] = useState<{ item: ShoppingListItem; index: number } | null>(null);

  const show = useCallback((list: ShoppingList) => setItems(list.items), []);

  useEffect(() => {
    Promise.all([shoppingList.get(), recipeService.list()]).then(([list, all]) => {
      setRecipes(all);
      show(list);
      setLoading(false);
    });
  }, [shoppingList, recipeService, show]);

  const rows: ShoppingRow[] = useMemo(
    () =>
      sortForShopping(items).map((item) => ({
        item,
        recipes: recipes.filter((r) => item.recipeIds.includes(r.id)),
      })),
    [items, recipes],
  );

  const add = useCallback(async () => {
    if (!draft.trim()) return;
    setDraft('');
    show(await shoppingList.addByName(draft));
  }, [draft, shoppingList, show]);

  const toggle = useCallback(
    async (item: ShoppingListItem) => show(await shoppingList.setChecked(item.id, !item.checked)),
    [shoppingList, show],
  );

  const remove = useCallback(
    async (item: ShoppingListItem) => {
      setRemoved({ item, index: items.findIndex((i) => i.id === item.id) });
      show(await shoppingList.remove(item.id));
    },
    [items, shoppingList, show],
  );

  const undo = useCallback(async () => {
    if (!removed) return;
    setRemoved(null);
    show(await shoppingList.restore(removed.item, removed.index));
  }, [removed, shoppingList, show]);

  const [review, setReview] = useState<PantryDraft[] | null>(null);
  const [saving, setSaving] = useState(false);
  const savingNow = useRef(false);

  /** Starts the last look at what was bought. */
  const startPantryReview = useCallback(
    () =>
      setReview(
        items.filter((i) => i.checked).map((item) => draftFor(item, pantryCategoryOf(item.name) ?? null)),
      ),
    [items],
  );

  const chooseCategory = useCallback(
    (id: string, category: PantryCategory) =>
      setReview((drafts) => drafts && drafts.map((d) => (d.item.id === id ? draftFor(d.item, category) : d))),
    [],
  );

  const cancelPantryReview = useCallback(() => setReview(null), []);

  /** The ticked items go into the pantry. A second tap while it runs does nothing. */
  const saveToPantry = useCallback(async (): Promise<{ ok: boolean }> => {
    if (!review || savingNow.current || review.some((d) => !d.category || !d.expiresAt)) return { ok: false };
    savingNow.current = true;
    setSaving(true);
    try {
      const { list, failed } = await shoppingList.moveToPantry(
        review.map(({ item, category, expiresAt }) => ({
          listItemId: item.id,
          name: item.name,
          quantity: item.amount ?? 1,
          unit: item.unit || 'st',
          category: category!,
          expiresAt: expiresAt!,
        })),
      );
      if (!list) return { ok: false }; // not known what is left: keep the review, try again
      show(list);
      setRemoved(null);
      // What did not get saved stays on the list and in the review, to try again.
      setReview(failed ? (drafts) => drafts && drafts.filter((d) => list.items.some((i) => i.id === d.item.id)) : null);
      return { ok: !failed };
    } catch {
      return { ok: false };
    } finally {
      savingNow.current = false;
      setSaving(false);
    }
  }, [review, shoppingList, show]);

  const clearChecked = useCallback(async () => {
    setRemoved(null);
    show(await shoppingList.clearChecked());
  }, [shoppingList, show]);

  return {
    rows,
    loading,
    draft,
    setDraft,
    add,
    toggle,
    remove,
    removed: removed && {
      item: removed.item,
      recipes: recipes.filter((r) => removed.item.recipeIds.includes(r.id)),
    },
    undo,
    hasChecked: items.some((i) => i.checked),
    review,
    saving,
    canSavePantry: !!review && review.length > 0 && review.every((d) => d.category),
    startPantryReview,
    chooseCategory,
    cancelPantryReview,
    saveToPantry,
    clearChecked,
  };
}
