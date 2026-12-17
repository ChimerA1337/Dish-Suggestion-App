import { Recipe } from './types';

/** Uppskattad totalkostnad för ett recept i SEK. */
export function recipeTotalCostSek(recipe: Recipe): number {
  return recipe.ingredients.reduce((sum, i) => sum + i.estimatedPriceSek, 0);
}

/** Uppskattad kostnad per portion i SEK. */
export function recipeCostPerServingSek(recipe: Recipe): number {
  return recipeTotalCostSek(recipe) / recipe.servings;
}
