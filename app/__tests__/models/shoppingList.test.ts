import { addToList, restoreAt, sortForShopping } from '../../src/models/shoppingList';
import { ShoppingListItem } from '../../src/models/types';

let n = 0;
const newId = () => `i${++n}`;
const milk = { name: 'Mjölk', amount: 2, unit: 'dl' };

describe('shopping list', () => {
  it('adds amounts of the same ingredient and unit together and keeps both recipes', () => {
    let list = addToList([], [{ ...milk, recipeId: 'a' }], newId);
    list = addToList(list, [{ ...milk, name: 'mjölk', amount: 1.5, recipeId: 'b' }], newId);
    list = addToList(list, [{ ...milk, recipeId: 'b' }], newId);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ name: 'Mjölk', amount: 5.5, unit: 'dl', recipeIds: ['a', 'b'] });
  });

  it('keeps different units, and typed items, on their own lines', () => {
    const list = addToList([], [milk, { ...milk, unit: 'l' }, { name: 'Mjölk' }, { name: 'mjölk' }], newId);
    expect(list.map((i) => [i.amount, i.unit])).toEqual([[2, 'dl'], [2, 'l'], [undefined, undefined]]);
  });

  it('does not add to a ticked line, which is already bought', () => {
    const [bought] = addToList([], [milk], newId);
    const list = addToList([{ ...bought, checked: true }], [milk], newId);
    expect(list.map((i) => [i.amount, i.checked])).toEqual([[2, true], [2, false]]);
  });

  it('sorts ticked items last and restores a removed item to its place', () => {
    const items = addToList([], [{ name: 'a' }, { name: 'b' }, { name: 'c' }], newId);
    const ticked: ShoppingListItem[] = items.map((i) => (i.name === 'a' ? { ...i, checked: true } : i));
    expect(sortForShopping(ticked).map((i) => i.name)).toEqual(['b', 'c', 'a']);
    expect(restoreAt([items[0], items[2]], items[1], 1)).toEqual(items);
  });
});
