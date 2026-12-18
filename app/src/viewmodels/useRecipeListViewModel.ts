import { useCallback } from 'react';
import { useServices } from '../di/ServicesContext';
import { recipeCostPerServingSek } from '../models/recipe';
import { Recipe } from '../models/types';
import { RestrictionViolation, restrictionViolations } from '../models/violations';
import { useCheckedLoad } from './useCheckedLoad';

export interface RecipeListItem {
  recipe: Recipe;
  costPerServingSek: number;
  /** Allergies and diets the recipe breaks. */
  violations: RestrictionViolation[];
}

export function useRecipeListViewModel() {
  const { recipes: recipeService, profile } = useServices();

  const load = useCallback(async (): Promise<RecipeListItem[]> => {
    const [recipes, { preferences }] = await Promise.all([recipeService.list(), profile.getProfile()]);
    return recipes.map((recipe) => ({
      recipe,
      costPerServingSek: recipeCostPerServingSek(recipe),
      violations: restrictionViolations(recipe, preferences),
    }));
  }, [recipeService, profile]);
  const { data, checkFailed, loading, reload } = useCheckedLoad(load);

  return { items: data ?? [], loading, checkFailed, reload };
}
