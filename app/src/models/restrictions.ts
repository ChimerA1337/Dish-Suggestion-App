import data from './restrictionRules.json';

// Looks ingredients up in the table from matching/ingredients.json; the rules are explained
// in matching/restrictions.py. The data is generated (python -m matching.export_restrictions)
// and the behaviour is pinned by matching/tests/restriction_cases.json.

const invisible = new RegExp(`[${data.invisible}]`, 'g');

/** The form in which names are compared, as `_key` in restrictions.py. */
export const key = (name: string) =>
  name
    .replace(invisible, '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[ \t\r\n\u00a0]+/g, ' ')
    .replace(/^ | $/g, '');

/** Name to tags, from lists of names per set of tags. */
const byName = (groups: Record<string, string[]>) =>
  new Map(
    Object.entries(groups).flatMap(([tags, names]) => {
      const list = tags.split(' ').filter(Boolean);
      return names.map((name): [string, string[]] => [name, list]);
    }),
  );

const restrictions = byName(data.restrictions);
const ingredients = byName(data.ingredients);

/**
 * 'unsure' when the restriction or the ingredient is not in the table, or when it depends
 * on the product (a tag ending in "?").
 */
function judge(restriction: string, ingredient: string): 'free' | 'contains' | 'unsure' {
  const forbidden = restrictions.get(key(restriction));
  if (!forbidden) return 'unsure';
  if (forbidden.length === 0) return 'free';
  const tags = ingredients.get(key(ingredient));
  if (!tags) return 'unsure';
  if (forbidden.some((tag) => tags.includes(tag))) return 'contains';
  return forbidden.some((tag) => tags.includes(`${tag}?`)) ? 'unsure' : 'free';
}

/** Whether an ingredient breaks an allergy or diet, or cannot be shown not to. */
export function breaksRestriction(restriction: string, ingredient: string): boolean {
  return judge(restriction, ingredient) !== 'free';
}

/**
 * Whether an ingredient is excluded without knowing that it breaks the restriction: it is
 * not in the table, or it depends on the product. The user is told "may contain".
 */
export function isUnrecognised(restriction: string, ingredient: string): boolean {
  return judge(restriction, ingredient) === 'unsure';
}
