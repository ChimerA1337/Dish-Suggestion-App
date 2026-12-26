import { act, renderHook } from '@testing-library/react-native';
import { SMART_DEFAULT_DAYS } from '../../src/models/pantry';
import { createTestServices, servicesWrapper } from '../../src/testing/testServices';
import { failOnDemand } from '../../src/testing/failOnDemand';
import { useAddPantryItemViewModel } from '../../src/viewmodels/useAddPantryItemViewModel';
import { daysFromNow } from '../../src/utils';

async function listWithChecked(names: string[]) {
  const ctx = createTestServices({ onboarded: true, pantry: [], recipes: [] });
  const control = failOnDemand(ctx.repos);
  for (const name of names) await ctx.services.shoppingList.addByName(name);
  for (const item of (await ctx.services.shoppingList.get()).items)
    await ctx.services.shoppingList.setChecked(item.id, true);
  return { ...ctx, control };
}
const entriesOf = async (services: ReturnType<typeof createTestServices>['services']) =>
  (await services.shoppingList.get()).items.map((i) => ({
    listItemId: i.id,
    name: i.name,
    quantity: 1,
    unit: 'st',
    category: 'mejeri' as const,
    expiresAt: '2027-01-05',
  }));

describe('moving list items to the pantry, when things fail', () => {
  it('does not add twice when the removal from the list failed and it is tried again', async () => {
    const { services, control } = await listWithChecked(['Mjölk']);
    const entries = await entriesOf(services);
    control.fail('shoppingList.update');
    const first = await services.shoppingList.moveToPantry(entries);
    expect(first.failed).toBe(true);
    expect(await services.pantry.list()).toHaveLength(1);
    const second = await services.shoppingList.moveToPantry(entries);
    expect(second.failed).toBe(false);
    expect(await services.pantry.list()).toHaveLength(1);
    expect(second.list?.items).toEqual([]);
  });

  it('does not reject, and does not add twice, when reading the list afterwards fails', async () => {
    const { services, control } = await listWithChecked(['Mjölk', 'Smör']);
    const entries = await entriesOf(services);
    control.fail('shoppingList.get');
    const first = await services.shoppingList.moveToPantry(entries);
    expect(first).toEqual({ list: null, failed: true });
    const second = await services.shoppingList.moveToPantry(entries);
    expect(second.failed).toBe(false);
    expect(await services.pantry.list()).toHaveLength(2);
  });

  it('does not add twice when the add worked but its answer was lost', async () => {
    const { services, control } = await listWithChecked(['Mjölk']);
    const entries = await entriesOf(services);
    control.fail('pantry.add', { afterRun: true });
    expect((await services.shoppingList.moveToPantry(entries)).failed).toBe(true);
    expect((await services.shoppingList.moveToPantry(entries)).failed).toBe(false);
    expect(await services.pantry.list()).toHaveLength(1);
  });
});

describe('adding to the pantry', () => {
  const setup = async () => {
    const ctx = createTestServices({ onboarded: true, pantry: [], recipes: [] });
    const control = failOnDemand(ctx.repos);
    const hook = await renderHook(() => useAddPantryItemViewModel(), { wrapper: servicesWrapper(ctx.services) });
    return { ...ctx, control, hook };
  };

  it('the date follows the category after a ±day press, and says so', async () => {
    const { hook } = await setup();
    await act(async () => hook.result.current.setName('Ris'));
    expect(hook.result.current.expiresAt).toBe(daysFromNow(SMART_DEFAULT_DAYS.skafferi));
    await act(async () => hook.result.current.shiftDays(3));
    await act(async () => hook.result.current.setName('Lax'));
    expect(hook.result.current.category).toBe('fisk');
    expect(hook.result.current.expiresAt).toBe(daysFromNow(SMART_DEFAULT_DAYS.fisk + 3));
    expect(hook.result.current.dateFollowedCategory).toBe(true);
    await act(async () => hook.result.current.shiftDays(1));
    expect(hook.result.current.dateFollowedCategory).toBe(false);
  });

  it('a chosen category also moves a date that the buttons moved', async () => {
    const { hook } = await setup();
    await act(async () => hook.result.current.setName('Ris'));
    await act(async () => hook.result.current.shiftDays(-2));
    await act(async () => hook.result.current.changeCategory('kött'));
    expect(hook.result.current.expiresAt).toBe(daysFromNow(SMART_DEFAULT_DAYS.kött - 2));
  });

  it('a date taken from the calendar stays when the category changes', async () => {
    const { hook } = await setup();
    await act(async () => hook.result.current.setName('Ris'));
    const own = new Date(2027, 0, 20);
    await act(async () => hook.result.current.pickDate(own));
    await act(async () => hook.result.current.changeCategory('fisk'));
    expect(hook.result.current.expiresAt).toBe('2027-01-20');
    expect(hook.result.current.dateFollowedCategory).toBe(false);
  });

  it('a failed save gives a message, resets saving, and can be tried again', async () => {
    const { hook, control, services } = await setup();
    await act(async () => hook.result.current.setName('Lax'));
    control.fail('pantry.add');
    let result: Awaited<ReturnType<typeof hook.result.current.save>> | undefined;
    await act(async () => {
      result = await hook.result.current.save();
    });
    expect(result).toEqual({ ok: false, title: 'saveFailedTitle', message: 'saveFailed' });
    expect(hook.result.current.saving).toBe(false);
    await act(async () => {
      result = await hook.result.current.save();
    });
    expect(result).toEqual({ ok: true });
    expect(await services.pantry.list()).toHaveLength(1);
  });

  it('two taps in the same moment add one item', async () => {
    const { hook, services } = await setup();
    await act(async () => hook.result.current.setName('Lax'));
    let results: unknown[] = [];
    await act(async () => {
      results = await Promise.all([hook.result.current.save(), hook.result.current.save()]);
    });
    expect(results).toContainEqual({ ok: true });
    expect(results).toContainEqual({ ok: false, busy: true });
    expect(await services.pantry.list()).toHaveLength(1);
  });

  it('a retry after a lost answer is the same item', async () => {
    const { hook, control, services } = await setup();
    await act(async () => hook.result.current.setName('Lax'));
    control.fail('pantry.add', { afterRun: true });
    await act(async () => void (await hook.result.current.save()));
    await act(async () => void (await hook.result.current.save()));
    expect(await services.pantry.list()).toHaveLength(1);
  });
});
