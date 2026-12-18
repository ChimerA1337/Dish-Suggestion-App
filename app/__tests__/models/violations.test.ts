import { DEMO_PREFERENCES, RECIPES } from '../../src/data/mock/mockData';
import { toggleDiet } from '../../src/models/preferences';
import { restrictionViolations } from '../../src/models/violations';
import { violationText } from '../../src/i18n/format';
import { sv } from '../../src/i18n/sv';

const falukorv = RECIPES.find((r) => r.id === 'r-falukorv')!;

it('labels each broken restriction and lists the ingredients behind it', () => {
  const prefs = { ...DEMO_PREFERENCES, allergies: ['Gluten', 'Skaldjur'], dietary: ['Vegetariskt'] };
  expect(restrictionViolations(falukorv, prefs)).toEqual([
    { kind: 'allergy', restriction: 'Gluten', ingredients: ['Falukorv', 'Vetemjöl', 'Senap'], uncertain: false },
    { kind: 'diet', restriction: 'Vegetariskt', ingredients: ['Falukorv'], uncertain: false },
  ]);
});

it('excludes a recipe without ingredients, as it cannot be judged', () => {
  const prefs = { ...DEMO_PREFERENCES, allergies: ['Gluten'], dietary: ['Inget särskilt'] };
  expect(restrictionViolations({ ...falukorv, ingredients: [] }, prefs)).toEqual([
    { kind: 'allergy', restriction: 'Gluten', ingredients: [''], uncertain: true },
  ]);
});

it('keeps "Inget särskilt" and the diets apart', () => {
  expect(toggleDiet(['Vegetariskt', 'Glutenfritt'], 'Inget särskilt')).toEqual(['Inget särskilt']);
  expect(toggleDiet(['Inget särskilt'], 'Veganskt')).toEqual(['Veganskt']);
  expect(toggleDiet(['Veganskt'], 'Veganskt')).toEqual([]);
  expect(toggleDiet(['Inget särskilt'], 'Inget särskilt')).toEqual([]);
});

it('words a suspicion differently from a match', () => {
  const allergy = { kind: 'allergy' as const, restriction: 'Gluten' };
  expect(violationText(sv, { ...allergy, uncertain: false })).toBe('Innehåller gluten');
  expect(violationText(sv, { ...allergy, uncertain: true })).toBe('Kan innehålla gluten');
});
