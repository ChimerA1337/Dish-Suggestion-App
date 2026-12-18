import { useCallback, useMemo, useState } from 'react';
import { useServices } from '../di/ServicesContext';
import { recipeTotalCostSek } from '../models/recipe';
import { rennetCheeses as findRennetCheeses } from '../models/rennet';
import { restrictionViolations } from '../models/violations';
import { useCheckedLoad } from './useCheckedLoad';

export function useRecipeViewModel(recipeId: string) {
  const { recipes, shoppingList, profile } = useServices();
  const [haveHome, setHaveHome] = useState<Record<number, boolean>>({});

  // The recipe is not handed out before the preferences that judge it.
  const load = useCallback(async () => {
    const [recipe, { preferences }] = await Promise.all([recipes.get(recipeId), profile.getProfile()]);
    return { recipe: recipe ?? null, preferences };
  }, [recipes, profile, recipeId]);
  const { data, checkFailed, loading, reload } = useCheckedLoad(load);
  const recipe = data?.recipe ?? null;
  const preferences = data?.preferences ?? null;

  const hasAllergies = (preferences?.allergies.length ?? 0) > 0;
  const violations = useMemo(
    () => (recipe && preferences ? restrictionViolations(recipe, preferences) : []),
    [recipe, preferences],
  );

  const rennetCheeses = useMemo(
    () => (recipe && preferences ? findRennetCheeses(recipe, preferences) : []),
    [recipe, preferences],
  );

  const toggleHaveHome = useCallback((idx: number) => {
    setHaveHome((h) => ({ ...h, [idx]: !h[idx] }));
  }, []);

  const costPerServingSek = recipe ? recipeTotalCostSek(recipe) / recipe.servings : 0;
  const missing = useMemo(
    () => (recipe ? recipe.ingredients.filter((_, idx) => !haveHome[idx]) : []),
    [recipe, haveHome],
  );

  /** Lägger allt som inte finns hemma i inköpslistan; returnerar antalet varor. */
  const addMissingToShoppingList = useCallback(async (): Promise<number> => {
    if (!recipe) return 0;
    await shoppingList.addRecipeIngredients(recipe, missing);
    return missing.length;
  }, [recipe, missing, shoppingList]);

  return { recipe, loading, checkFailed, reload, hasAllergies, violations, rennetCheeses, haveHome, toggleHaveHome, costPerServingSek, missing, addMissingToShoppingList };
}
