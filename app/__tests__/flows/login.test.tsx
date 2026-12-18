import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Share } from 'react-native';
import App from '../../App';
import { createMockRepositories, MockSeed } from '../../src/data/mock/mockRepositories';
import { en } from '../../src/i18n/en';
import { sv } from '../../src/i18n/sv';
import { createServices } from '../../src/services/createServices';
import { CODE, fakeAuth } from '../auth/fakeServer';

jest.setTimeout(30000);

afterEach(() => jest.restoreAllMocks());

const EMAIL = 'anna@example.se';

async function renderApp(language: 'sv' | 'en' = 'sv', seed: MockSeed = { onboarded: true }) {
  (globalThis as { mockPhoneLanguage?: string }).mockPhoneLanguage = language;
  const ctx = fakeAuth();
  const services = createServices(createMockRepositories(seed, { latency: 0 }), ctx.auth);
  await render(<App services={services} />);
  return ctx;
}

async function logIn(t: typeof sv) {
  await fireEvent.changeText(await screen.findByPlaceholderText(t.emailPlaceholder), EMAIL);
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

  await fireEvent.press(screen.getByText(t.logOut));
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
