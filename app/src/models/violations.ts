import { breaksRestriction, namesMatch } from './restrictions';
import { Preference, Recipe } from './types';

export interface RestrictionViolation {
  kind: 'allergy' | 'diet';
  restriction: string;
  /** Names of the ingredients that cause it. */
  ingredients: string[];
  /** Every ingredient is excluded only because it is not recognised. */
  uncertain: boolean;
}

/**
 * Whether an ingredient is excluded because the rules do not know it, not because they
 * matched it. `breaksRestriction` cannot tell the two apart yet: answer it here when it can.
 */
export function isUnrecognised(_restriction: string, _ingredient: string): boolean {
  return false;
}

/**
 * The allergies and diets a recipe breaks. Judged on the ingredients, never on the
 * recipe's own tags (same as `restriction_reason` in matching/scorer.py). Both the
 * filtering of suggestions and the warnings in the catalogue come from here.
 */
export function restrictionViolations(recipe: Recipe, prefs: Preference): RestrictionViolation[] {
  const names = recipe.ingredients.map((i) => i.name);
  const violation = (
    kind: RestrictionViolation['kind'],
    restriction: string,
    breaks: (name: string) => boolean,
  ): RestrictionViolation => {
    const ingredients = names.filter(breaks);
    return { kind, restriction, ingredients, uncertain: ingredients.every((i) => isUnrecognised(restriction, i)) };
  };
  return [
    ...prefs.allergies.map((allergy) =>
      violation('allergy', allergy, (name) => breaksRestriction(allergy, name) ?? namesMatch(name, allergy)),
    ),
    ...prefs.dietary.map((diet) => violation('diet', diet, (name) => breaksRestriction(diet, name) === true)),
  ].filter((v) => v.ingredients.length > 0);
}
