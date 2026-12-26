import { act, renderHook, waitFor } from '@testing-library/react-native';
import { fastestTravel } from '../../src/models/transport';
import { SMART_DEFAULT_DAYS } from '../../src/models/pantry';
import { createTestServices, servicesWrapper } from '../../src/testing/testServices';
import { daysFromNow, formatDay } from '../../src/utils';
import {
  STEP_COUNT,
  useAddPantryItemViewModel,
  useAppViewModel,
  useIdagViewModel,
  useOnboardingViewModel,
  usePantryViewModel,
  useProfileViewModel,
  useRecipeListViewModel,
  useRecipeViewModel,
  useStoresViewModel,
  useThemeViewModel,
} from '../../src/viewmodels';
import { DEMO_PREFERENCES, RECIPES } from '../../src/data/mock/mockData';

function setup(seed = {}) {
  const ctx = createTestServices(seed);
  return { ...ctx, wrapper: servicesWrapper(ctx.services) };
}

describe('useAppViewModel', () => {
  it('reports onboarding status and can mark it done', async () => {
    const { wrapper } = setup({ onboarded: false });
    const { result } = await renderHook(() => useAppViewModel(), { wrapper });
    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.onboarded).toBe(false);
    await act(() => result.current.markOnboarded());
    expect(result.current.onboarded).toBe(true);
  });
});

describe('useIdagViewModel', () => {
  it('loads suggestions and adds missing items to the shopping list', async () => {
    const { wrapper, services } = setup();
    const { result } = await renderHook(() => useIdagViewModel(new Date(2026, 11, 17)), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.suggestions.length).toBeGreaterThan(0);
    expect(formatDay(result.current.today, 'sv')).toBe('Torsdag 17 december');
    expect(formatDay(result.current.today, 'en')).toBe('Thursday 17 December');

    const first = result.current.suggestions[0];
    await act(() => result.current.addMissingToShoppingList(first));
    expect((await services.shoppingList.get()).items).toHaveLength(first.missingIngredients.length);
  });

  it('refresh reloads and clears the refreshing flag', async () => {
    const { wrapper } = setup();
    const { result } = await renderHook(() => useIdagViewModel(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => result.current.refresh());
    await waitFor(() => expect(result.current.refreshing).toBe(false));
  });
});

describe('usePantryViewModel', () => {
  it('reload picks up items added elsewhere', async () => {
    const { wrapper, services } = setup({ pantry: [] });
    const { result } = await renderHook(() => usePantryViewModel(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.items).toEqual([]);
    await services.pantry.add({ name: 'Ost', quantity: 1, unit: 'st', category: 'mejeri', expiresAt: '2030-01-01' });
    await act(() => result.current.reload());
    expect(result.current.items.map((i) => i.name)).toEqual(['Ost']);
  });
});

describe('useAddPantryItemViewModel', () => {
  it('rejects a missing name and an invalid quantity', async () => {
    const { wrapper } = setup();
    const { result } = await renderHook(() => useAddPantryItemViewModel(), { wrapper });
    let res = await act(() => result.current.save());
    expect(res).toEqual({ ok: false, title: 'nameMissingTitle', message: 'nameMissing' });

    await act(() => result.current.setName('Mjölk'));
    await act(() => result.current.setQuantity('0'));
    res = await act(() => result.current.save());
    expect(res).toMatchObject({ ok: false, title: 'badAmountTitle' });
  });

  it('never gives a typed or scanned item a date nobody chose', async () => {
    const { wrapper, services } = setup({ pantry: [] });
    const { result } = await renderHook(() => useAddPantryItemViewModel(), { wrapper });
    const refused = { ok: false, title: 'noCategoryTitle', message: 'noCategory' };
    expect(result.current).toMatchObject({ category: null, expiresAt: null, smartDefaultDays: null });

    await act(() => result.current.setName('Surströmming'));
    await act(() => result.current.shiftDays(7));
    expect(result.current.expiresAt).toBeNull();
    expect(await act(() => result.current.save())).toEqual(refused);

    // Neither a scanned product nor an unknown one keeps what was chosen for the one before.
    for (const barcode of ['7310960123456', '123']) {
      await act(() => result.current.changeCategory('skafferi'));
      await act(() => result.current.applyBarcode(barcode));
      expect(result.current).toMatchObject({ category: null, expiresAt: null });
    }
    await act(() => result.current.setName('Surströmming 300 g'));
    expect(await act(() => result.current.save())).toEqual(refused);
    expect(await services.pantry.list()).toEqual([]);
  });

  it('keeps a typed name when the barcode is unknown, but not one from an earlier scan', async () => {
    const { wrapper } = setup();
    const { result } = await renderHook(() => useAddPantryItemViewModel(), { wrapper });
    await act(() => result.current.setName('Kikärtor'));
    await act(() => result.current.applyBarcode('123'));
    expect(result.current.name).toBe('Kikärtor');

    await act(() => result.current.applyBarcode('7310960323456'));
    expect(result.current.name).toBe('Mjölk 3% 1 l');
    await act(() => result.current.applyBarcode('123'));
    expect(result.current.name).toBe('');

    // A scanned name that the user has edited is theirs.
    await act(() => result.current.applyBarcode('7310960323456'));
    await act(() => result.current.setName('Mjölk'));
    await act(() => result.current.applyBarcode('123'));
    expect(result.current.name).toBe('Mjölk');
  });

  it('keeps minced meat two days', async () => {
    const { wrapper } = setup();
    const { result } = await renderHook(() => useAddPantryItemViewModel(), { wrapper });
    await act(() => result.current.changeCategory('kött'));
    expect(result.current.expiresAt).toBe(daysFromNow(2));
  });

  it('sets a smart expiry per category and saves with a Swedish decimal comma', async () => {
    const { wrapper, services } = setup({ pantry: [] });
    const { result } = await renderHook(() => useAddPantryItemViewModel(), { wrapper });
    await act(() => result.current.changeCategory('fisk'));
    expect(result.current.expiresAt).toBe(daysFromNow(2));
    expect(result.current.smartDefaultDays).toBe(2);
    await act(() => result.current.shiftDays(7));
    expect(result.current.expiresAt).toBe(daysFromNow(9));

    await act(() => result.current.setName('  Lax  '));
    await act(() => result.current.setQuantity('1,5'));
    await act(() => result.current.setUnit('kg'));
    const res = await act(() => result.current.save());
    expect(res).toEqual({ ok: true });
    const [saved] = await services.pantry.list();
    expect(saved).toMatchObject({ name: 'Lax', quantity: 1.5, unit: 'kg', category: 'fisk', expiresAt: daysFromNow(9) });
  });

  it('fills the name from a scanned barcode', async () => {
    const { wrapper } = setup();
    const { result } = await renderHook(() => useAddPantryItemViewModel(), { wrapper });
    await act(() => result.current.applyBarcode('7310960323456'));
    expect(result.current.name).toBe('Mjölk 3% 1 l');
    expect(result.current.unknownBarcode).toBeNull();
    // Nothing made up is stored as the name of an unknown product.
    await act(() => result.current.applyBarcode('123'));
    expect(result.current.name).toBe('');
    expect(result.current.unknownBarcode).toBe('123');
  });
});

describe('useStoresViewModel', () => {
  it('loads stores sorted for the user transport mode', async () => {
    const { wrapper } = setup();
    const { result } = await renderHook(() => useStoresViewModel(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));
    const mins = result.current.stores.map((s) => fastestTravel(s, result.current.transportModes).minutes);
    expect(mins).toEqual([...mins].sort((a, b) => a - b));
  });
});

describe('recipe view models', () => {
  it('lists recipes with cost per serving', async () => {
    const { wrapper } = setup();
    const { result } = await renderHook(() => useRecipeListViewModel(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.items.length).toBeGreaterThan(0);
    expect(result.current.items[0].costPerServingSek).toBeGreaterThan(0);
  });

  it('tracks what is at home and adds only the rest to the shopping list', async () => {
    const { wrapper, services } = setup();
    const { result } = await renderHook(() => useRecipeViewModel('r-pannkakor'), { wrapper });
    await waitFor(() => expect(result.current.recipe).not.toBeNull());
    const total = result.current.recipe!.ingredients.length;
    expect(result.current.missing).toHaveLength(total);

    await act(() => result.current.toggleHaveHome(0));
    expect(result.current.haveHome[0]).toBe(true);
    expect(result.current.missing).toHaveLength(total - 1);

    const count = await act(() => result.current.addMissingToShoppingList());
    expect(count).toBe(total - 1);
    expect((await services.shoppingList.get()).items).toHaveLength(total - 1);
  });
});

describe('useProfileViewModel', () => {
  it('stores budget, household size and transport mode', async () => {
    const { wrapper, services } = setup();
    const { result } = await renderHook(() => useProfileViewModel(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(() => result.current.previewBudget(120));
    expect((await services.profile.getProfile()).preferences.budgetPerMealSek).not.toBe(120);
    await act(() => result.current.saveBudget(120));
    await act(() => result.current.saveHouseholdSize(5));
    await act(() => result.current.toggleTransport('cykel'));
    const { user, preferences } = await services.profile.getProfile();
    expect(preferences.budgetPerMealSek).toBe(120);
    expect(user).toMatchObject({ householdSize: 5, transportModes: ['cykel', 'kollektivtrafik'] });
  });
});

describe('choosing no transport at all', () => {
  it('is refused in the profile and leaves the saved modes alone', async () => {
    const { wrapper, services } = setup();
    const { result } = await renderHook(() => useProfileViewModel(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));
    const res = await act(() => result.current.toggleTransport('kollektivtrafik'));
    expect(res).toMatchObject({ ok: false, message: 'chooseTransport' });
    expect((await services.profile.getProfile()).user.transportModes).toEqual(['kollektivtrafik']);
  });

  it('is refused in onboarding', async () => {
    const { wrapper } = setup({ onboarded: false });
    const onDone = jest.fn();
    const { result } = await renderHook(() => useOnboardingViewModel(onDone), { wrapper });
    await act(() => result.current.toggleTransport('kollektivtrafik'));
    expect(await act(() => result.current.finish())).toEqual({ ok: false, message: 'chooseTransport' });
    expect(onDone).not.toHaveBeenCalled();
  });
});

describe('useOnboardingViewModel', () => {
  it('walks every step and saves the answers', async () => {
    const { wrapper, services } = setup({ onboarded: false });
    const onDone = jest.fn();
    const { result } = await renderHook(() => useOnboardingViewModel(onDone), { wrapper });

    await act(() => result.current.toggleCuisine('Svenskt'));
    expect(result.current.cuisines).toEqual([]);
    expect(result.current.canNext).toBe(false);
    await act(() => result.current.toggleCuisine('Indiskt'));
    expect(result.current.canNext).toBe(true);

    await act(() => result.current.toggleAllergy('Nötter'));
    await act(() => result.current.setBudget(50));
    await act(() => result.current.setHouseholdSize(99));
    expect(result.current.householdSize).toBe(8);
    await act(() => result.current.toggleTransport('bil'));

    for (let i = 0; i < STEP_COUNT - 1; i++) await act(() => result.current.next());
    expect(result.current.isLastStep).toBe(true);
    expect(result.current.canNext).toBe(false);

    const res = await act(() => result.current.finish());
    expect(res).toEqual({ ok: true });
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(await services.profile.isOnboarded()).toBe(true);
    const { user, preferences } = await services.profile.getProfile();
    expect(preferences).toMatchObject({ cuisines: ['Indiskt'], allergies: ['Nötter'], budgetPerMealSek: 50 });
    expect(user).toMatchObject({ householdSize: 8, transportModes: ['kollektivtrafik', 'bil'] });
  });

  it('refuses to finish without a cuisine', async () => {
    const { wrapper } = setup({ onboarded: false });
    const onDone = jest.fn();
    const { result } = await renderHook(() => useOnboardingViewModel(onDone), { wrapper });
    await act(() => result.current.toggleCuisine('Svenskt'));
    const res = await act(() => result.current.finish());
    expect(res).toEqual({ ok: false, message: 'chooseCuisine' });
    expect(onDone).not.toHaveBeenCalled();
  });
});

describe('useThemeViewModel', () => {
  it('defaults to the system theme and stores a choice', async () => {
    const { wrapper, services } = setup();
    const { result } = await renderHook(() => useThemeViewModel(), { wrapper });
    expect(result.current.preference).toBe('system');

    await act(() => result.current.setPreference('dark'));
    expect(result.current.preference).toBe('dark');
    expect(await services.theme.getPreference()).toBe('dark');
  });

  it('loads the stored choice', async () => {
    const { wrapper } = setup({ themePreference: 'light' });
    const { result } = await renderHook(() => useThemeViewModel(), { wrapper });
    await waitFor(() => expect(result.current.preference).toBe('light'));
  });
});

describe('editing preferences in Profil', () => {
  async function profileVm(seed = {}) {
    const ctx = setup(seed);
    const { result } = await renderHook(() => useProfileViewModel(), { wrapper: ctx.wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));
    return { ...ctx, result };
  }

  const preferencesOf = async (services: ReturnType<typeof createTestServices>['services']) =>
    (await services.profile.getProfile()).preferences;

  it('saves cuisines, dislikes, allergies and diets as they are tapped', async () => {
    const { result, services } = await profileVm();
    await act(() => result.current.toggleCuisine('Indiskt'));
    await act(() => result.current.toggleDislike('Koriander'));
    await act(() => result.current.toggleAllergy('Gluten'));
    await act(() => result.current.toggleDietary('Vegetariskt'));
    expect(await preferencesOf(services)).toMatchObject({
      cuisines: ['Svenskt', 'Italienskt', 'Indiskt'],
      dislikes: [],
      allergies: ['Gluten'],
      dietary: ['Vegetariskt'],
    });
  });

  it('keeps every one of several quick taps', async () => {
    const { result, services } = await profileVm();
    await act(() =>
      Promise.all([
        result.current.toggleAllergy('Gluten'),
        result.current.toggleAllergy('Ägg'),
        result.current.toggleAllergy('Laktos'),
        result.current.toggleAllergy('Ägg'),
      ]),
    );
    expect(result.current.prefs!.allergies).toEqual(['Gluten', 'Laktos']);
    expect((await preferencesOf(services)).allergies).toEqual(['Gluten', 'Laktos']);
  });

  it('keeps the last cuisine, and still saves an allergy', async () => {
    const { result, services } = await profileVm();
    await act(() => result.current.toggleCuisine('Svenskt'));
    const res = await act(() => result.current.toggleCuisine('Italienskt'));
    expect(res).toMatchObject({ ok: false, message: 'chooseCuisine' });
    expect(result.current.prefs!.cuisines).toEqual(['Italienskt']);

    expect(await act(() => result.current.toggleAllergy('Ägg'))).toEqual({ ok: true });
    expect(await preferencesOf(services)).toMatchObject({ cuisines: ['Italienskt'], allergies: ['Ägg'] });
  });

  it('shows the old value again when saving fails', async () => {
    const { result, services } = await profileVm();
    jest.spyOn(services.profile, 'saveProfile').mockRejectedValueOnce(new Error('offline'));
    const res = await act(() => result.current.toggleAllergy('Gluten'));
    expect(res).toEqual({ ok: false, title: 'notSavedTitle', message: 'saveFailed' });
    expect(result.current.prefs!.allergies).toEqual([]);

    expect(await act(() => result.current.toggleAllergy('Ägg'))).toEqual({ ok: true });
    expect((await preferencesOf(services)).allergies).toEqual(['Ägg']);
  });
});

describe('recipe warnings', () => {
  const preferences = { ...DEMO_PREFERENCES, allergies: ['Gluten'] };

  it('keeps every recipe in the list and marks the ones that break a restriction', async () => {
    const { wrapper } = setup({ preferences });
    const { result } = await renderHook(() => useRecipeListViewModel(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));
    const broken = (id: string) =>
      result.current.items.find((i) => i.recipe.id === id)?.violations.map((v) => v.restriction);
    expect(result.current.items).toHaveLength(RECIPES.length);
    expect(broken('r-pasta-aglio')).toEqual(['Gluten']);
    expect(broken('r-lax-ugn')).toEqual([]);
  });

  it('names the ingredients at fault in the recipe view', async () => {
    const { wrapper } = setup({ preferences });
    const { result } = await renderHook(() => useRecipeViewModel('r-pasta-aglio'), { wrapper });
    await waitFor(() => expect(result.current.violations).toHaveLength(1));
    expect(result.current.violations[0].ingredients).toEqual(['Spaghetti']);
  });
});
