import { useCallback, useEffect, useState } from 'react';
import { useServices } from '../di/ServicesContext';
import { recipeCostPerServingSek } from '../models/recipe';
import { Recipe } from '../models/types';
import { RestrictionViolation, restrictionViolations } from '../models/violations';

export interface RecipeListItem {
  recipe: Recipe;
  costPerServingSek: number;
  /** Allergies and diets the recipe breaks. */
  violations: RestrictionViolation[];
}

export function useRecipeListViewModel() {
  const { recipes: recipeService, profile } = useServices();
  const [items, setItems] = useState<RecipeListItem[]>([]);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    const [recipes, { preferences }] = await Promise.all([recipeService.list(), profile.getProfile()]);
    setItems(
      recipes.map((recipe) => ({
        recipe,
        costPerServingSek: recipeCostPerServingSek(recipe),
        violations: restrictionViolations(recipe, preferences),
      })),
    );
    setLoading(false);
  }, [recipeService, profile]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { items, loading, reload };
}
