import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert, Share } from 'react-native';
import App from '../../App';
import { createMockRepositories, EMPTY_SEED, MockSeed } from '../../src/data/mock/mockRepositories';
import { en } from '../../src/i18n/en';
import { sv } from '../../src/i18n/sv';
import * as ServicesContext from '../../src/di/ServicesContext';
import { createServices } from '../../src/services/createServices';
import { Services } from '../../src/services/types';
import { CODE, fakeAuth } from '../auth/fakeServer';

jest.setTimeout(30000);

afterEach(() => jest.restoreAllMocks());

const emptyRepositories = () => createMockRepositories(EMPTY_SEED, { latency: 0 });

/** The services the screens are using right now. */
function watchServices() {
  let latest: Services;
  const real = ServicesContext.useServices;
  jest.spyOn(ServicesContext, 'useServices').mockImplementation(() => (latest = real()));
  return { current: () => latest };
}

const EMAIL = 'anna@example.se';

async function renderApp(language: 'sv' | 'en' = 'sv', seed: MockSeed = { onboarded: true }) {
  (globalThis as { mockPhoneLanguage?: string }).mockPhoneLanguage = language;
  const ctx = fakeAuth();
  const repos = createMockRepositories(seed, { latency: 0 });
  const services = createServices(repos, {
    auth: ctx.auth,
    // The seed is Anna's (and the trial's); anyone else, and nobody, gets nothing.
    repositoriesFor: (owner) => (owner === 'trial' || owner === `account:${EMAIL}` ? repos : emptyRepositories()),
    clearStored: async () => {},
  });
  await render(<App services={services} />);
  return { ...ctx, repos, services };
}

/** Answers the next question with its destructive button. */
const confirmAlerts = () =>
  jest.spyOn(Alert, 'alert').mockImplementation((_, __, buttons) => {
    buttons?.find((b) => b.style === 'destructive')?.onPress?.();
  });

async function logIn(t: typeof sv, email = EMAIL) {
  await fireEvent.changeText(await screen.findByPlaceholderText(t.emailPlaceholder), email);
  await fireEvent.press(screen.getByText(t.sendCode));
  await fireEvent.changeText(await screen.findByPlaceholderText(t.codePlaceholder), CODE);
  await fireEvent.press(screen.getAllByRole('button', { name: t.logIn })[0]);
}

it.each([
  ['sv', sv],
  ['en', en],
] as const)('logs in with a code, downloads the data and logs out (%s)', async (language, t) => {
  const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
  const { server, store } = await renderApp(language);
  await logIn(t);
  await fireEvent.press(await screen.findByText(t.tabs.Profil));
  expect(await screen.findByText(t.signedInAs(EMAIL))).toBeTruthy();
  expect(server.accounts).toContain(EMAIL);

  await fireEvent.press(screen.getByText(t.downloadData));
  await waitFor(() => expect(share).toHaveBeenCalled());
  expect(share.mock.calls[0][0]).toMatchObject({ message: expect.stringContaining(EMAIL) });

  const ask = confirmAlerts();
  await fireEvent.press(screen.getByText(t.logOut));
  expect(ask.mock.calls[0].slice(0, 2)).toEqual([t.logOut, t.logOutRemoves]);
  expect(await screen.findByText(t.tryWithoutAccount)).toBeTruthy();
  expect(store.current()).toBeNull();
});

it('can be tried without an account, and logged in to from Profil', async () => {
  const { server } = await renderApp();
  await fireEvent.press(await screen.findByText(sv.tryWithoutAccount));
  await fireEvent.press(await screen.findByText(sv.tabs.Profil));
  expect(server.calls).toEqual([]);
  await fireEvent.press(await screen.findByText(sv.logIn));
  await logIn(sv);
  // Signing in starts the app over with the account's own data, on the first tab.
  await fireEvent.press(await screen.findByText(sv.tabs.Profil));
  expect(await screen.findByText(sv.signedInAs(EMAIL))).toBeTruthy();
});

it('says what is wrong with an address or a code', async () => {
  await renderApp();
  await fireEvent.changeText(await screen.findByPlaceholderText(sv.emailPlaceholder), 'anna');
  await fireEvent.press(screen.getByText(sv.sendCode));
  expect(await screen.findByText(sv.authInvalidEmail)).toBeTruthy();
  await fireEvent.changeText(screen.getByPlaceholderText(sv.emailPlaceholder), EMAIL);
  await fireEvent.press(screen.getByText(sv.sendCode));
  await fireEvent.changeText(await screen.findByPlaceholderText(sv.codePlaceholder), '000000');
  await fireEvent.press(screen.getAllByRole('button', { name: sv.logIn })[0]);
  expect(await screen.findByText(sv.authWrongCode)).toBeTruthy();
});

it('explains what deleting removes and asks for a new code first', async () => {
  const { server } = await renderApp();
  await logIn(sv);
  await fireEvent.press(await screen.findByText(sv.tabs.Profil));
  await fireEvent.press(await screen.findByText(sv.deleteAccount));
  expect(screen.getByText(sv.deleteExplanation)).toBeTruthy();
  await fireEvent.press(screen.getByText(sv.sendDeleteCode));
  await fireEvent.changeText(await screen.findByPlaceholderText(sv.codePlaceholder), CODE);
  expect(server.accounts).toContain(EMAIL);
  await fireEvent.press(screen.getByText(sv.confirmDelete));
  expect(await screen.findByText(sv.tryWithoutAccount)).toBeTruthy();
  expect(server.accounts).not.toContain(EMAIL);
});

it('shows no login anywhere without configuration', async () => {
  (globalThis as { mockPhoneLanguage?: string }).mockPhoneLanguage = 'sv';
  await render(<App services={createServices(createMockRepositories({ onboarded: true }, { latency: 0 }))} />);
  await fireEvent.press(await screen.findByText(sv.tabs.Profil));
  await screen.findByText(sv.theme);
  expect(screen.queryByText(sv.account)).toBeNull();
  expect(screen.queryByText(sv.logIn)).toBeNull();
});

// Another person may use the phone next: nothing of the last one may be left.
const ANNA: MockSeed = {
  onboarded: true,
  preferences: { cuisines: [], dislikes: [], allergies: ['Nötter'], dietary: [], budgetPerMealSek: 75 },
  themePreference: 'dark',
};

async function openProfile() {
  await logIn(sv);
  await fireEvent.press(await screen.findByText(sv.tabs.Profil));
  await screen.findByText(sv.signedInAs(EMAIL));
}

async function expectEmptied(current: () => Services) {
  const services = current();
  expect(await services.profile.isOnboarded()).toBe(false);
  const { preferences, user } = await services.profile.getProfile();
  expect(preferences).toMatchObject({ allergies: [], dietary: [], dislikes: [], cuisines: [] });
  expect(user.name).toBe('');
  expect(await services.pantry.list()).toEqual([]);
  expect((await services.shoppingList.get()).items).toEqual([]);
  // Belongs to the phone, not the person.
  expect(await services.theme.getPreference()).toBe('dark');
}

it.each([
  [
    'logging out',
    async () => {
      confirmAlerts();
      await fireEvent.press(screen.getByText(sv.logOut));
    },
  ],
  [
    'deleting the account',
    async () => {
      await fireEvent.press(screen.getByText(sv.deleteAccount));
      await fireEvent.press(screen.getByText(sv.sendDeleteCode));
      await fireEvent.changeText(await screen.findByPlaceholderText(sv.codePlaceholder), CODE);
      await fireEvent.press(screen.getByText(sv.confirmDelete));
    },
  ],
])('leaves nothing for the next person after %s', async (_, leave) => {
  const seen = watchServices();
  const { repos } = await renderApp('sv', ANNA);
  await repos.shoppingList.update((items, newId) => [
    ...items,
    { id: newId(), name: 'Anna hemlighet', recipeIds: [], checked: false },
  ]);
  await openProfile();
  await leave();
  await screen.findByText(sv.tryWithoutAccount);

  await logIn(sv, 'bo@example.se');
  // Onboarding again, where the allergy question has not been answered.
  expect(await screen.findByText(sv.next)).toBeTruthy();
  expect(screen.queryByText(sv.tabs.Profil)).toBeNull();
  await expectEmptied(seen.current);
});

it('does not let a save that was on its way reach the next person', async () => {
  const seen = watchServices();
  const { repos } = await renderApp('sv', ANNA);
  await openProfile();
  const before = seen.current();
  confirmAlerts();
  await fireEvent.press(screen.getByText(sv.logOut));
  await screen.findByText(sv.tryWithoutAccount);
  // The old screen's save arrives now.
  await act(async () => {
    await before.pantry.add({ name: 'Annas lax', quantity: 1, unit: 'st', category: 'fisk', expiresAt: '2030-01-01' });
  });
  expect(await seen.current().pantry.list()).toEqual([]);
  expect((await repos.pantry.list()).map((i) => i.name)).toContain('Annas lax');
});

it('opens no share sheet for an export that was on its way at log out', async () => {
  const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
  const { auth, server } = await renderApp();
  await openProfile();
  let answer!: () => void;
  server.holding['GET /api/account/export'] = new Promise((resolve) => (answer = resolve));
  await fireEvent.press(screen.getByText(sv.downloadData));
  await waitFor(() => expect(server.count('GET /api/account/export')).toBe(1));
  await act(() => auth.signOut());
  await act(async () => {
    answer();
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
  expect(share).not.toHaveBeenCalled();
});

it.each([
  ['sv', sv],
  ['en', en],
] as const)('tells a user who was signed out by the server that the phone was emptied (%s)', async (language, t) => {
  const { server } = await renderApp(language);
  await logIn(t);
  await act(async () => {
    server.deleteAccountElsewhere(EMAIL);
  });
  await fireEvent.press(await screen.findByText(t.tabs.Profil));
  await fireEvent.press(await screen.findByText(t.downloadData));
  expect(await screen.findByText(t.authAccountGone)).toBeTruthy();
  expect(t.authAccountGone).toMatch(language === 'sv' ? /telefonen/ : /phone/);
  expect(t.authSessionEnded).toMatch(language === 'sv' ? /telefonen/ : /phone/);
});
