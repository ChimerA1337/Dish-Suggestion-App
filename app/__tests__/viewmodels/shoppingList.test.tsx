import { act, renderHook, waitFor } from '@testing-library/react-native';
import React from 'react';
import { ServicesProvider } from '../../src/di/ServicesContext';
import { useShoppingListViewModel } from '../../src/viewmodels';
import { createTestServices } from '../../src/testing/testServices';

async function setup() {
  const { services } = createTestServices();
  const recipe = (await services.recipes.get('r-pannkakor'))!;
  await services.shoppingList.addRecipeIngredients(recipe, recipe.ingredients.slice(0, 2));
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <ServicesProvider services={services}>{children}</ServicesProvider>
  );
  const { result } = await renderHook(() => useShoppingListViewModel(), { wrapper });
  await waitFor(() => expect(result.current.loading).toBe(false));
  const names = () => result.current.rows.map((r) => r.item.name);
  return { result, names, recipe, services };
}

describe('useShoppingListViewModel', () => {
  it('adds typed items, moves ticked ones down and clears them', async () => {
    const { result, names, recipe } = await setup();
    const [first, second] = recipe.ingredients.map((i) => i.name);
    expect(result.current.rows[0].recipes.map((r) => r.id)).toEqual(['r-pannkakor']);

    await act(() => result.current.setDraft('  Kaffe '));
    await act(() => result.current.add());
    expect(names()).toEqual([first, second, 'Kaffe']);
    expect(result.current.draft).toBe('');
    await act(() => result.current.add());
    expect(names()).toHaveLength(3);

    await act(() => result.current.toggle(result.current.rows[0].item));
    expect(names()).toEqual([second, 'Kaffe', first]);
    expect(result.current.hasChecked).toBe(true);

    await act(() => result.current.clearChecked());
    expect(names()).toEqual([second, 'Kaffe']);
    expect(result.current.hasChecked).toBe(false);
  });

  it('removes one item and undoes it in place', async () => {
    const { result, names, services } = await setup();
    const before = names();

    await act(() => result.current.remove(result.current.rows[0].item));
    expect(names()).toEqual(before.slice(1));
    expect(result.current.removed?.item.name).toBe(before[0]);

    await act(() => result.current.undo());
    expect(names()).toEqual(before);
    expect(result.current.removed).toBeNull();
    expect((await services.shoppingList.get()).items.map((i) => i.name)).toEqual(before);
  });

  it('keeps both of two quick ticks', async () => {
    const { result } = await setup();
    const [a, b] = result.current.rows.map((r) => r.item);
    await act(() => Promise.all([result.current.toggle(a), result.current.toggle(b)]));
    expect(result.current.rows.map((r) => r.item.checked)).toEqual([true, true]);
  });
});
