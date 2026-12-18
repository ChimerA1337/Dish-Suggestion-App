import { breaksRestriction, isUnrecognised } from './restrictions';
import { Preference, Recipe } from './types';

export { isUnrecognised };

export interface RestrictionViolation {
  kind: 'allergy' | 'diet';
  restriction: string;
  /** Names of the ingredients that cause it. */
  ingredients: string[];
  /** Every ingredient is excluded only because it is not recognised. */
  uncertain: boolean;
}

/**
 * The allergies and diets a recipe breaks. Judged on the ingredients, never on the
 * recipe's own tags (same as `restriction_reason` in matching/scorer.py). Both the
 * filtering of suggestions and the warnings in the catalogue come from here.
 */
export function restrictionViolations(recipe: Recipe, prefs: Preference): RestrictionViolation[] {
  // A recipe without ingredients cannot be judged, so it breaks every restriction.
  const names = recipe.ingredients.length ? recipe.ingredients.map((i) => i.name) : [''];
  const violation = (kind: RestrictionViolation['kind'], restriction: string): RestrictionViolation => {
    const ingredients = names.filter((name) => breaksRestriction(restriction, name));
    return { kind, restriction, ingredients, uncertain: ingredients.every((i) => isUnrecognised(restriction, i)) };
  };
  return [
    ...prefs.allergies.map((allergy) => violation('allergy', allergy)),
    ...prefs.dietary.map((diet) => violation('diet', diet)),
  ].filter((v) => v.ingredients.length > 0);
}
