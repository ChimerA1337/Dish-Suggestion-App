import { DEFAULT_SHOPPING_STORE_ID } from '../../src/services/createServices';
import { createTestServices } from '../../src/testing/testServices';
import { daysUntil } from '../../src/utils';

describe('services over mock repositories', () => {
  it('lists the pantry soonest-expiring first', async () => {
    const { services } = createTestServices();
    const items = await services.pantry.list();
    const days = items.map((i) => daysUntil(i.expiresAt));
    expect(days).toEqual([...days].sort((a, b) => a - b));
  });

  it('adds a pantry item that then shows up in the list', async () => {
    const { services } = createTestServices({ pantry: [] });
    const created = await services.pantry.add({
      name: 'Gurka',
      quantity: 1,
      unit: 'st',
      category: 'grönsaker',
      expiresAt: '2030-01-01',
    });
    expect(created.id).toMatch(/^pan-/);
    expect(await services.pantry.list()).toEqual([created]);
  });

  it('finds products by barcode', async () => {
    const { services } = createTestServices();
    expect((await services.pantry.findProductByBarcode('7310960123456'))?.name).toBe('Köttfärs 12% 500 g');
    expect(await services.pantry.findProductByBarcode('000')).toBeUndefined();
  });

  it('sorts stores by travel time with the fastest saved transport mode', async () => {
    const { services } = createTestServices();
    const { preferences } = await services.profile.getProfile();
    await services.profile.saveProfile({ ...preferences, householdSize: 2, transportModes: ['gang', 'bil'] });
    const { stores, transportModes } = await services.stores.listByTravelTime();
    expect(transportModes).toEqual(['gang', 'bil']);
    const minutes = stores.map((s) => Math.min(s.travelMinutes.gang, s.travelMinutes.bil));
    expect(minutes).toEqual([...minutes].sort((a, b) => a - b));
  });

  it('completes onboarding and stores the answers', async () => {
    const { services } = createTestServices({ onboarded: false });
    expect(await services.profile.isOnboarded()).toBe(false);
    await services.profile.completeOnboarding({
      preferences: { cuisines: ['Indiskt'], dislikes: [], allergies: ['Laktos'], dietary: [], budgetPerMealSek: 50 },
      householdSize: 4,
      transportModes: ['cykel'],
    });
    expect(await services.profile.isOnboarded()).toBe(true);
    const { user, preferences } = await services.profile.getProfile();
    expect(user).toMatchObject({ householdSize: 4, transportModes: ['cykel'] });
    expect(preferences).toMatchObject({ cuisines: ['Indiskt'], allergies: ['Laktos'], budgetPerMealSek: 50 });
  });

  it('adds missing ingredients from a suggestion and from a recipe to the shopping list', async () => {
    const { services } = createTestServices();
    const [suggestion] = await services.suggestions.getSuggestions();
    let list = await services.shoppingList.addMissingFromSuggestion(suggestion);
    expect(list.items).toHaveLength(suggestion.missingIngredients.length);
    expect(list.items.every((i) => i.storeId === suggestion.store.id && !i.checked)).toBe(true);

    const recipe = (await services.recipes.get('r-pannkakor'))!;
    list = await services.shoppingList.addRecipeIngredients(recipe, recipe.ingredients.slice(0, 1));
    const last = list.items[list.items.length - 1];
    expect(last).toMatchObject({ storeId: DEFAULT_SHOPPING_STORE_ID, recipeTitle: recipe.title });

    list = await services.shoppingList.toggleItem(last.id);
    expect(list.items[list.items.length - 1].checked).toBe(true);
  });

  it('keeps state isolated between instances', async () => {
    const a = createTestServices();
    const b = createTestServices();
    await a.services.profile.completeOnboarding({
      preferences: { cuisines: [], dislikes: [], allergies: [], dietary: [], budgetPerMealSek: 30 },
      householdSize: 1,
      transportModes: ['gang'],
    });
    expect(await b.services.profile.isOnboarded()).toBe(false);
  });
});
