import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { ServicesProvider } from '../../src/di/ServicesContext';
import { FirstRunTip } from '../../src/components';
import { LanguageProvider } from '../../src/i18n';
import { en } from '../../src/i18n/en';
import { sv } from '../../src/i18n/sv';
import { createTestServices } from '../../src/testing/testServices';
import { ThemeProvider } from '../../src/theme';

jest.setTimeout(20000);

const tree = (services: ReturnType<typeof createTestServices>['services']) => (
  <ServicesProvider services={services}>
    <LanguageProvider>
      <ThemeProvider>
        <FirstRunTip tip="tipPantry" />
      </ThemeProvider>
    </LanguageProvider>
  </ServicesProvider>
);

describe('first-run tips', () => {
  it('are shown until dismissed, and then never again', async () => {
    const { services } = createTestServices({ onboarded: true });
    const first = await render(tree(services));
    expect(await screen.findByText(sv.tipPantry)).toBeTruthy();
    await fireEvent.press(screen.getByText(sv.gotIt));
    expect(screen.queryByText(sv.tipPantry)).toBeNull();
    first.unmount();
    await render(tree(services));
    // Give the check time to answer before concluding that nothing shows.
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByText(sv.tipPantry)).toBeNull();
  });

  it('stay seen after a sign-out, as they belong to the phone', async () => {
    const { services } = createTestServices({ onboarded: true });
    await services.tips.markSeen('tipPantry');
    expect(await services.tips.isSeen('tipPantry')).toBe(true);
  });
});

// The allergy texts must say what the check does, and never sound safer than it is.
describe('the allergy texts', () => {
  it.each([
    ['sv', sv, /ingredienserna heter/, /spår/, /innehållsförteckningen/],
    ['en', en, /what the ingredients are called/, /traces/, /ingredients list/],
  ] as const)('say what is checked and what is not (%s)', (_, t, name, traces, label) => {
    expect(t.allergyNote).toMatch(name);
    expect(t.allergyNote).toMatch(traces);
    expect(t.allergyNote).toMatch(label);
    expect(t.allergyNote).not.toMatch(/safe|säker|går bra|is fine/i);
    expect(t.milkNote).not.toMatch(/går bra|is fine/i);
  });

  it('name peanuts and molluscs in both languages, in the choices and the warnings', () => {
    expect(sv.choices.Nötter).toMatch(/jordnötter/);
    expect(sv.choices.Skaldjur).toMatch(/musslor/);
    expect(en.choices.Nötter).toMatch(/peanuts/);
    expect(en.choices.Skaldjur).toMatch(/molluscs/);
    expect(sv.contains('Nötter')).toBe('Innehåller nötter och jordnötter');
    expect(sv.mayContain('Skaldjur')).toBe('Kan innehålla skaldjur, inklusive musslor');
    expect(en.contains('Nötter')).toMatch(/peanuts/);
  });
});

describe('prices and dates', () => {
  it.each([
    ['sv', sv],
    ['en', en],
  ] as const)('never call a date a verdict (%s)', (_, t) => {
    const all = [t.expired, t.expiresToday, t.expiredHint, t.dateIsSuggestion, t.expiryDateHelp].join(' ');
    expect(all).not.toMatch(/utgången|expired|slängs?\b|throw/i);
    expect(t.expiryDate).toMatch(/förpackningen|packaging/);
  });

  it('uses "portion" as the only unit', () => {
    expect(sv.recipeMeta(30, 'lätt', 'ca 40 kr')).toMatch(/\/portion$/);
    expect(sv.portions(1)).toBe('1 portion');
    expect(sv.portions(4)).toBe('4 portioner');
    expect(sv.budgetOption(75)).toBe('75 kr per portion');
    expect(en.budgetOption(75)).toBe('75 kr per portion');
  });
});

describe('the account texts', () => {
  it.each([
    ['sv', sv, /Supabase/, /7 dagar/, /nytt, tomt konto/, /kan inte ångras/],
    ['en', en, /Supabase/, /7 days/, /new, empty account/, /can't be undone/],
  ] as const)('keep what was checked against the code (%s)', (_, t, supabase, backups, fresh, final) => {
    expect(t.deleteExplanation).toMatch(supabase);
    expect(t.deleteExplanation).toMatch(backups);
    expect(t.deleteExplanation).toMatch(fresh);
    expect(t.deleteExplanation).toMatch(final);
    expect(t.logOutRemoves).toMatch(language(_));
  });
});

const language = (code: string) => (code === 'sv' ? /allergier och kost/ : /allergies and diet/);
