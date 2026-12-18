import { useCallback, useEffect, useMemo, useState } from 'react';
import { useServices } from '../di/ServicesContext';
import { recipeTotalCostSek } from '../models/recipe';
import { Preference, Recipe } from '../models/types';
import { rennetCheeses as findRennetCheeses } from '../models/rennet';
import { restrictionViolations } from '../models/violations';

export function useRecipeViewModel(recipeId: string) {
  const { recipes, shoppingList, profile } = useServices();
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [preferences, setPreferences] = useState<Preference | null>(null);
  const [haveHome, setHaveHome] = useState<Record<number, boolean>>({});

  useEffect(() => {
    recipes.get(recipeId).then((r) => setRecipe(r ?? null));
  }, [recipes, recipeId]);

  useEffect(() => {
    profile.getProfile().then((p) => setPreferences(p.preferences));
  }, [profile]);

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

  return { recipe, hasAllergies, violations, rennetCheeses, haveHome, toggleHaveHome, costPerServingSek, missing, addMissingToShoppingList };
}
