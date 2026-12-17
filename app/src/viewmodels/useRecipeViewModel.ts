import { useCallback, useEffect, useMemo, useState } from 'react';
import { useServices } from '../di/ServicesContext';
import { recipeTotalCostSek } from '../models/recipe';
import { Recipe } from '../models/types';

export function useRecipeViewModel(recipeId: string) {
  const { recipes, shoppingList } = useServices();
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [haveHome, setHaveHome] = useState<Record<number, boolean>>({});

  useEffect(() => {
    recipes.get(recipeId).then((r) => setRecipe(r ?? null));
  }, [recipes, recipeId]);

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

  return { recipe, haveHome, toggleHaveHome, costPerServingSek, missing, addMissingToShoppingList };
}
