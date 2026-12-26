import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { Platform } from 'react-native';
import { ServicesProvider } from '../../src/di/ServicesContext';
import { LanguageProvider } from '../../src/i18n';
import { AddPantryItemScreen } from '../../src/screens';
import { ThemeProvider } from '../../src/theme';
import { en } from '../../src/i18n/en';
import { sv } from '../../src/i18n/sv';
import { createTestServices } from '../../src/testing/testServices';
import { daysFromNow, formatDate, isoDate, parseDate } from '../../src/utils';

jest.mock('@react-native-community/datetimepicker', () => {
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: (props: object) => <View {...props} />,
    DateTimePickerAndroid: { open: jest.fn() },
  };
});

const open = DateTimePickerAndroid.open as jest.Mock;
// Far enough ahead that the quick buttons could not reach it in a few taps.
const PACKAGE_DATE = daysFromNow(400);
const shown = (days: number) => formatDate(daysFromNow(days), 'sv');

// Only the screen under test: drawing the whole app made each test slow enough to fail on a busy machine.
async function addKott(os: 'ios' | 'android') {
  jest.replaceProperty(Platform, 'OS', os);
  const services = createTestServices({ onboarded: true, recipes: [] }).services;
  const navigation = { goBack: jest.fn() } as unknown as React.ComponentProps<typeof AddPantryItemScreen>['navigation'];
  await render(
    <ServicesProvider services={services}>
      <LanguageProvider>
        <ThemeProvider>
          <AddPantryItemScreen navigation={navigation} />
        </ThemeProvider>
      </LanguageProvider>
    </ServicesProvider>,
  );
  await fireEvent.press(await screen.findByText(sv.categories.kött));
  return services;
}

const tapDate = (days: number) => fireEvent.press(screen.getByText(shown(days)));
const pickInCalendar = (iso: string) =>
  fireEvent(screen.getByTestId('date-calendar'), 'valueChange', {}, parseDate(iso));

afterEach(() => {
  jest.restoreAllMocks();
  open.mockClear();
});

describe('iOS', () => {
  it('opens a calendar in the page, in the app language, and takes the chosen day', async () => {
    await addKott('ios');
    await tapDate(2);
    const calendar = screen.getByTestId('date-calendar');
    expect(calendar.props).toMatchObject({ locale: 'sv-SE', themeVariant: 'light', display: 'inline' });
    await pickInCalendar(PACKAGE_DATE);
    expect(screen.getByText(formatDate(PACKAGE_DATE, 'sv'))).toBeTruthy();
    // The package decides now: no talk of a suggestion.
    expect(screen.queryByText(sv.dateIsSuggestion)).toBeNull();
    await fireEvent.press(screen.getByText(sv.dateDone));
    expect(screen.queryByTestId('date-calendar')).toBeNull();
    expect(open).not.toHaveBeenCalled();
  });
});

describe('Android', () => {
  it('opens a dialog and takes the chosen day', async () => {
    const services = await addKott('android');
    await tapDate(2);
    expect(screen.queryByTestId('date-calendar')).toBeNull();
    const [options] = open.mock.calls[0];
    expect(isoDate(options.value)).toBe(daysFromNow(2));
    expect(options.negativeButton).toEqual({ label: sv.cancel });
    // Late in the evening is still that day.
    const late = parseDate(PACKAGE_DATE);
    late.setHours(23, 59);
    await act(async () => options.onValueChange({}, late));

    await fireEvent.changeText(screen.getByPlaceholderText(sv.namePlaceholder), 'Korv');
    await fireEvent.press(screen.getByText(sv.saveItem));
    const saved = (await services.pantry.list()).find((i) => i.name === 'Korv');
    expect(saved?.expiresAt).toBe(PACKAGE_DATE);
  });

  it('keeps the date when the dialog is cancelled', async () => {
    await addKott('android');
    await tapDate(2);
    const [options] = open.mock.calls[0];
    await act(async () => options.onDismiss?.());
    expect(screen.getByText(shown(2))).toBeTruthy();
    expect(screen.getByText(sv.dateIsSuggestion)).toBeTruthy();
    expect(options.onChange).toBeUndefined();
  });
});

it('keeps a date from the package when the category changes', async () => {
  await addKott('ios');
  await tapDate(2);
  await pickInCalendar(PACKAGE_DATE);
  await fireEvent.press(screen.getByText(sv.categories.mejeri));
  expect(screen.getByText(formatDate(PACKAGE_DATE, 'sv'))).toBeTruthy();
});

it('keeps the quick buttons and marks a date that has passed', async () => {
  await addKott('ios');
  await fireEvent.press(screen.getByText(sv.minusDay));
  await fireEvent.press(screen.getByText(sv.minusDay));
  expect(screen.queryByText(sv.datePassed)).toBeNull(); // today
  await fireEvent.press(screen.getByText(sv.minusDay));
  expect(screen.getByText(sv.datePassed)).toBeTruthy();
});

it('has the new words in English too', () => {
  expect([en.changeDate, en.dateDone, en.datePassed].every(Boolean)).toBe(true);
});
