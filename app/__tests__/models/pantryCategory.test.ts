import categories from '../../src/models/pantryCategories.json';
import { SMART_DEFAULT_DAYS } from '../../src/models/pantry';
import { pantryCategoryOf } from '../../src/models/pantryCategory';
import rules from '../../src/models/restrictionRules.json';

it('uses only categories the app has days for', () => {
  expect(Object.keys(categories).filter((c) => !(c in SMART_DEFAULT_DAYS))).toEqual([]);
});

it.each([
  ['Köttfärs', 'kött'],
  ['Kycklingfilé', 'kött'],
  ['chicken breast', 'kött'],
  ['Laxfilé', 'fisk'],
  ['Ris', 'skafferi'],
  // Keep differently from the rest of their entry.
  ['Kokt ris', undefined],
  ['Uppvispat ägg', undefined],
  // Unsure, or not the exact name.
  ['Musslor', undefined],
  ['Tonfisk', undefined],
  ['Ris med kyckling', undefined],
  ['Kryptonit', undefined],
  ['', undefined],
])('%s is %s', (name, expected) => {
  expect(pantryCategoryOf(name)).toBe(expected);
});

it('keeps the categories out of the allergy rules', () => {
  expect(Object.keys(rules).sort()).toEqual(['_generated', 'english', 'ingredients', 'invisible', 'restrictions']);
});
