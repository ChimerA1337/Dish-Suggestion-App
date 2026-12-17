import { useCallback, useEffect, useState } from 'react';
import { useServices } from '../di/ServicesContext';
import { recipeCostPerServingSek } from '../models/recipe';
import { Recipe } from '../models/types';

export interface RecipeListItem {
  recipe: Recipe;
  costPerServingSek: number;
}

export function useRecipeListViewModel() {
  const { recipes: recipeService } = useServices();
  const [items, setItems] = useState<RecipeListItem[]>([]);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    const recipes = await recipeService.list();
    setItems(recipes.map((recipe) => ({ recipe, costPerServingSek: recipeCostPerServingSek(recipe) })));
    setLoading(false);
  }, [recipeService]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { items, loading, reload };
}
