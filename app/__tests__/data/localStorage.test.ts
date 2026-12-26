import { createLocalStorage, KeyValueStore } from '../../src/data/local/localStorage';
import { createMockRepositories, EMPTY_SEED } from '../../src/data/mock/mockRepositories';
import { DEMO_PANTRY } from '../../src/data/mock/mockData';

function memoryStore(initial: Record<string, string> = {}) {
  const data = { ...initial };
  const control = { failWrites: false, pause: null as null | Promise<void> };
  const kv: KeyValueStore = {
    getItem: async (k) => (k in data ? data[k] : null),
    setItem: async (k, v) => {
      if (control.pause) await control.pause;
      if (control.failWrites) throw new Error('disk full');
      data[k] = v;
    },
    removeItem: async (k) => {
      delete data[k];
    },
  };
  return { kv, data, control };
}

/** One "run" of the app on this phone. */
function startApp(kv: KeyValueStore, seed = {}) {
  const storage = createLocalStorage(kv);
  const device = storage.deviceData();
  return {
    storage,
    repos: createMockRepositories(seed, { latency: 0, persist: { user: storage.openUserData(), device } }),
    next: () =>
      createMockRepositories(EMPTY_SEED, { latency: 0, persist: { user: storage.openUserData(), device, startOver: true } }),
  };
}

const item = { name: 'Ris', quantity: 1, unit: 'kg', category: 'skafferi', expiresAt: '2027-06-01' } as const;

describe('local storage', () => {
  it('the first start shows the demo data; after a restart only what was saved', async () => {
    const { kv } = memoryStore();
    const first = startApp(kv);
    expect((await first.repos.pantry.list()).length).toBe(DEMO_PANTRY.length);
    await first.repos.pantry.add(item as never);

    const second = startApp(kv);
    const list = await second.repos.pantry.list();
    expect(list.length).toBe(DEMO_PANTRY.length + 1);
    expect(list.some((p) => p.name === 'Ris')).toBe(true);
  });

  it('a restart keeps profile, choices, onboarding, list, theme, language and tips', async () => {
    const { kv } = memoryStore();
    const a = startApp(kv);
    await a.repos.user.updatePreferences({ allergies: ['Gluten'] });
    await a.repos.user.setOnboarded(true);
    await a.repos.user.setThemePreference('dark');
    await a.repos.user.setLanguagePreference('en');
    await a.repos.user.markTipSeen('tip-a');
    await a.repos.shoppingList.update((items, id) => [
      ...items,
      { id: id(), name: 'Mjölk', quantity: 1, unit: 'l', recipeIds: [], checked: false } as never,
    ]);

    const b = startApp(kv);
    expect((await b.repos.user.getPreferences()).allergies).toEqual(['Gluten']);
    expect(await b.repos.user.isOnboarded()).toBe(true);
    expect(await b.repos.user.getThemePreference()).toBe('dark');
    expect(await b.repos.user.getLanguagePreference()).toBe('en');
    expect(await b.repos.user.getSeenTips()).toEqual(['tip-a']);
    expect((await b.repos.shoppingList.get()).items.map((i) => i.name)).toEqual(['Mjölk']);
  });

  it.each([
    ['not JSON', '{oops'],
    ['an unknown version', JSON.stringify({ version: 99, pantry: [] })],
    ['a partial document', JSON.stringify({ version: 1, pantry: [] })],
    ['a bad pantry item', JSON.stringify({ version: 1, pantry: [{ id: 1 }] })],
  ])('ignores %s: empty phone, allergies not answered', async (_name, raw) => {
    const { kv } = memoryStore({ 'dish.userData': raw });
    const app = startApp(kv);
    expect(await app.repos.pantry.list()).toEqual([]);
    expect(await app.repos.user.isOnboarded()).toBe(false);
    expect((await app.repos.shoppingList.get()).items).toEqual([]);
  });

  it('damaged device data falls back to the defaults', async () => {
    const { kv } = memoryStore({ 'dish.device': '{"version":1,"theme":"pink"}' });
    const app = startApp(kv);
    expect(await app.repos.user.getThemePreference()).toBe('system');
    expect(await app.repos.user.getSeenTips()).toEqual([]);
  });

  it('the next person starts empty and the old data is gone, but theme, language and tips stay', async () => {
    const { kv, data } = memoryStore();
    const a = startApp(kv);
    await a.repos.pantry.add(item as never);
    await a.repos.user.setOnboarded(true);
    await a.repos.user.setThemePreference('dark');
    await a.repos.user.markTipSeen('tip-a');

    const next = a.next();
    expect(await next.pantry.list()).toEqual([]);
    expect(await next.user.isOnboarded()).toBe(false);
    expect(await next.user.getThemePreference()).toBe('dark');
    expect(await next.user.getSeenTips()).toEqual(['tip-a']);
    expect(data['dish.userData']).not.toContain('Ris');

    const restarted = startApp(kv);
    expect(await restarted.repos.pantry.list()).toEqual([]);
    expect(await restarted.repos.user.getThemePreference()).toBe('dark');
  });

  it('a late write by the old session cannot bring its data back', async () => {
    const { kv, data, control } = memoryStore();
    const a = startApp(kv);
    await a.repos.user.getUser(); // loaded
    let release!: () => void;
    control.pause = new Promise<void>((r) => (release = r));
    const slow = a.repos.pantry.add(item as never);
    await Promise.resolve();
    const next = a.next();
    control.pause = null;
    await next.pantry.list();
    release();
    await slow;
    expect(data['dish.userData']).not.toContain('Ris');
  });

  it('two quick writes end with the newest state', async () => {
    const { kv } = memoryStore();
    const a = startApp(kv);
    await Promise.all([
      a.repos.pantry.add({ ...item, name: 'Ett' } as never),
      a.repos.pantry.add({ ...item, name: 'Två' } as never),
      a.repos.user.updatePreferences({ allergies: ['Ägg'] }),
    ]);
    const b = startApp(kv);
    const names = (await b.repos.pantry.list()).map((p) => p.name);
    expect(names).toEqual(expect.arrayContaining(['Ett', 'Två']));
    expect((await b.repos.user.getPreferences()).allergies).toEqual(['Ägg']);
  });

  it('a failed write leaves the old document whole, and the next change saves again', async () => {
    const { kv, control, data } = memoryStore();
    const a = startApp(kv);
    await a.repos.pantry.add({ ...item, name: 'Ett' } as never);
    const before = data['dish.userData'];
    control.failWrites = true;
    await a.repos.pantry.add({ ...item, name: 'Två' } as never);
    expect(data['dish.userData']).toBe(before);
    control.failWrites = false;
    await a.repos.pantry.add({ ...item, name: 'Tre' } as never);
    const names = (await startApp(kv).repos.pantry.list()).map((p) => p.name);
    expect(names).toEqual(expect.arrayContaining(['Ett', 'Två', 'Tre']));
  });
});
