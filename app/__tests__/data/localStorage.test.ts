import { createLocalStorage, KeyValueStore } from '../../src/data/local/localStorage';
import { createMockRepositories, EMPTY_SEED } from '../../src/data/mock/mockRepositories';
import { DEMO_PANTRY } from '../../src/data/mock/mockData';

function memoryStore(initial: Record<string, string> = {}) {
  const data = { ...initial };
  const control = { failWrites: false, failReads: 0, pause: null as null | Promise<void> };
  const kv: KeyValueStore = {
    getItem: async (k) => {
      if (control.failReads > 0) {
        control.failReads--;
        throw new Error('cannot read');
      }
      return k in data ? data[k] : null;
    },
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
function startApp(kv: KeyValueStore, owner: string | null = 'device') {
  const storage = createLocalStorage(kv);
  const device = storage.deviceData();
  const statuses: string[] = [];
  const reposFor = (who: string | null) =>
    createMockRepositories(who === 'device' || who === 'trial' ? undefined : EMPTY_SEED, {
      latency: 0,
      persist: { user: storage.openUserData(who), device, onStatus: (st) => statuses.push(st) },
    });
  return {
    storage,
    statuses,
    repos: reposFor(owner),
    /** Someone else signs in on the same phone. */
    as: reposFor,
    /** A sign-out: the stored data goes, and the next session starts with nobody. */
    next: () => {
      void storage.clearUserData();
      return reposFor(null);
    },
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
    ['an old version', JSON.stringify({ version: 1, pantry: [] })],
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
    expect(data['dish.userData'] ?? '').not.toContain('Ris');

    const restarted = startApp(kv, 'account:anna@example.se');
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
    expect(data['dish.userData'] ?? '').not.toContain('Ris');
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

  const owned = (owner: string) =>
    JSON.stringify({
      version: 2,
      owner,
      pantry: [],
      user: { id: 'u', name: 'Anna', householdSize: 2, transportModes: ['gang'], location: { address: 'x', lat: 59, lng: 18 }, createdAt: '2026-12-01' },
      preferences: { cuisines: [], dislikes: [], allergies: ['Nötter'], dietary: [], budgetPerMealSek: 60 },
      onboarded: true,
      shoppingList: { id: 'l', items: [], updatedAt: '2026-12-01T10:00:00Z' },
      idCounter: 1000,
    });

  it("someone else's saved data is never used, not even allergies, and is written over", async () => {
    const { kv, data } = memoryStore({ 'dish.userData': owned('account:anna@example.se') });
    const app = startApp(kv, 'account:bo@example.se');
    expect((await app.repos.user.getPreferences()).allergies).toEqual([]);
    expect(await app.repos.user.isOnboarded()).toBe(false);
    expect(await app.repos.pantry.list()).toEqual([]);
    expect(data['dish.userData']).toContain('account:bo@example.se');
    expect(data['dish.userData']).not.toContain('Nötter');
  });

  it('the owner gets their own data back', async () => {
    const { kv } = memoryStore({ 'dish.userData': owned('account:anna@example.se') });
    const app = startApp(kv, 'account:anna@example.se');
    expect((await app.repos.user.getPreferences()).allergies).toEqual(['Nötter']);
  });

  it('nobody has the phone yet: nothing is read, nothing is saved', async () => {
    const { kv, data } = memoryStore({ 'dish.userData': owned('account:anna@example.se') });
    const before = data['dish.userData'];
    const app = startApp(kv, null);
    expect(await app.repos.user.isOnboarded()).toBe(false);
    await app.repos.pantry.add(item as never);
    expect(data['dish.userData']).toBe(before);
  });

  it('a trial and an account do not share data', async () => {
    const { kv } = memoryStore();
    const trial = startApp(kv, 'trial');
    await trial.repos.pantry.add(item as never);
    const account = startApp(kv).as('account:anna@example.se');
    expect(await account.pantry.list()).toEqual([]);
  });

  it('a read that fails twice leaves the disk alone, saves nothing and says so', async () => {
    const { kv, data, control } = memoryStore();
    await startApp(kv).repos.pantry.add(item as never);
    const before = data['dish.userData'];
    control.failReads = 4; // the user data and the device data each try twice
    const app = startApp(kv);
    expect(await app.repos.pantry.list()).toEqual([]);
    await app.repos.user.updatePreferences({ allergies: ['Ägg'] });
    expect(data['dish.userData']).toBe(before);
    expect(app.statuses).toContain('readOnly');
  });

  it('a read that fails once is tried again', async () => {
    const { kv, control } = memoryStore();
    await startApp(kv).repos.pantry.add(item as never);
    control.failReads = 1;
    const list = await startApp(kv).repos.pantry.list();
    expect(list.some((p) => p.name === 'Ris')).toBe(true);
  });

  it('data from a newer version is left exactly as it is', async () => {
    const newer = JSON.stringify({ version: 99, whatever: true });
    const { kv, data } = memoryStore({ 'dish.userData': newer });
    const app = startApp(kv);
    expect(await app.repos.user.isOnboarded()).toBe(false);
    await app.repos.pantry.add(item as never);
    expect(data['dish.userData']).toBe(newer);
    expect(app.statuses).toContain('readOnly');
  });

  it('damaged data is kept as a copy before it is written over', async () => {
    const { kv, data } = memoryStore({ 'dish.userData': '{oops' });
    const app = startApp(kv);
    await app.repos.user.isOnboarded();
    expect(data['dish.userData.damaged']).toBe('{oops');
    expect(data['dish.userData']).toContain('"version":2');
  });

  it('a sign-out removes the stored data and the copy', async () => {
    const { kv, data } = memoryStore({ 'dish.userData.damaged': 'x' });
    const app = startApp(kv);
    await app.repos.pantry.add(item as never);
    app.next();
    await app.storage.clearUserData();
    expect(data['dish.userData']).toBeUndefined();
    expect(data['dish.userData.damaged']).toBeUndefined();
  });

  it('says so once saving has failed twice in a row, and again when it works', async () => {
    const { kv, control } = memoryStore();
    const app = startApp(kv);
    await app.repos.user.isOnboarded();
    control.failWrites = true;
    await app.repos.pantry.add({ ...item, name: 'Ett' } as never);
    expect(app.statuses).not.toContain('writeFailing');
    await app.repos.pantry.add({ ...item, name: 'Två' } as never);
    expect(app.statuses).toContain('writeFailing');
    control.failWrites = false;
    await app.repos.pantry.add({ ...item, name: 'Tre' } as never);
    expect(app.statuses[app.statuses.length - 1]).toBe('ok');
  });
});
