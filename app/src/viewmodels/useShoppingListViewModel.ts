import { useCallback, useEffect, useMemo, useState } from 'react';
import { useServices } from '../di/ServicesContext';
import { sortForShopping } from '../models/shoppingList';
import { Recipe, ShoppingList, ShoppingListItem } from '../models/types';

export interface ShoppingRow {
  item: ShoppingListItem;
  /** The recipes it is for, for their names in the user's language. */
  recipes: Recipe[];
}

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
    clearChecked,
  };
}
