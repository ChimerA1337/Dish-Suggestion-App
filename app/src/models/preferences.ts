// The choices offered in onboarding and Profil.

export const CUISINES = ['Svenskt', 'Italienskt', 'Asiatiskt', 'Mexikanskt', 'Indiskt', 'Mellanöstern'];
export const DISLIKES = ['Koriander', 'Chili', 'Fisk', 'Svamp', 'Lök', 'Paprika'];
export const ALLERGIES = ['Gluten', 'Laktos', 'Nötter', 'Ägg', 'Skaldjur'];
export const NO_DIET = 'Inget särskilt';
export const DIETARY = ['Vegetariskt', 'Veganskt', 'Glutenfritt', 'Laktosfritt', NO_DIET];

export const NO_CUISINE_MESSAGE = 'Välj minst ett kök';

export const toggleChoice = (list: string[], value: string) =>
  list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

/** Like toggleChoice, but "Inget särskilt" and the actual diets exclude each other. */
export function toggleDiet(list: string[], value: string): string[] {
  if (value === NO_DIET) return list.includes(NO_DIET) ? [] : [NO_DIET];
  return toggleChoice(
    list.filter((v) => v !== NO_DIET),
    value,
  );
}
