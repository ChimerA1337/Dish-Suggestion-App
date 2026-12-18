import type { Language, Recipe, RecipeIngredient } from '../models/types';
import type { RestrictionViolation } from '../models/violations';
import { MESSAGES, Messages } from './messages';

export function violationText(
  t: Messages,
  { kind, restriction, uncertain }: Pick<RestrictionViolation, 'kind' | 'restriction' | 'uncertain'>,
): string {
  if (kind === 'allergy') return (uncertain ? t.mayContain : t.contains)(restriction);
  return (uncertain ? t.maybeNotDiet : t.notDiet)(restriction);
}

export function expiryText(t: Messages, daysLeft: number): string {
  if (daysLeft < 0) return t.expired;
  if (daysLeft === 0) return t.expiresToday;
  return t.daysLeft(daysLeft);
}

export const formatNumber = (value: number, language: Language) =>
  new Intl.NumberFormat(MESSAGES[language].locale).format(value);

export const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export interface LocalizedRecipe {
  title: string;
  description: string;
  instructions: string[];
  /** By the stored (Swedish) ingredient name. */
  ingredientName: (name: string) => string;
  /** The parts of an ingredient, ready to join. */
  ingredient: (ingredient: RecipeIngredient) => { amount: string; unit: string; name: string };
}

/**
 * The recipe as shown in a language. Display only: the stored recipe stays Swedish, and
 * that is what the allergy rules read. Without a translation the Swedish text is shown.
 */
export function localizeRecipe(recipe: Recipe, language: Language): LocalizedRecipe {
  const translation = language === 'sv' ? undefined : recipe.translations?.[language];
  const swedishName = (name: string) => translation?.ingredients[name]?.name ?? name;
  return {
    title: translation?.title ?? recipe.title,
    description: translation?.description ?? recipe.description,
    instructions: translation?.instructions ?? recipe.instructions,
    ingredientName: swedishName,
    ingredient: ({ name, amount, unit }) => ({
      amount: formatNumber(amount, language),
      // An empty translated unit ("3 eggs") is deliberate.
      unit: translation?.ingredients[name]?.unit ?? MESSAGES[language].units[unit] ?? unit,
      name: swedishName(name),
    }),
  };
}
