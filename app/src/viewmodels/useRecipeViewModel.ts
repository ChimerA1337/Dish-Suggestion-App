import { useCallback, useEffect, useMemo, useState } from 'react';
import { useServices } from '../di/ServicesContext';
import { recipeTotalCostSek } from '../models/recipe';
import { Recipe } from '../models/types';

export function useRecipeViewModel(recipeId: string) {
  const { recipes, shoppingList, profile } = useServices();
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [hasAllergies, setHasAllergies] = useState(false);
  const [haveHome, setHaveHome] = useState<Record<number, boolean>>({});

  useEffect(() => {
    recipes.get(recipeId).then((r) => setRecipe(r ?? null));
  }, [recipes, recipeId]);

  useEffect(() => {
    profile.getProfile().then(({ preferences }) => setHasAllergies(preferences.allergies.length > 0));
  }, [profile]);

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

  return { recipe, hasAllergies, haveHome, toggleHaveHome, costPerServingSek, missing, addMissingToShoppingList };
}
