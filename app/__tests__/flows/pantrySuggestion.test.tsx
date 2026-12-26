import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { ServicesProvider } from '../../src/di/ServicesContext';
import { LanguageProvider } from '../../src/i18n';
import { sv } from '../../src/i18n/sv';
import { SMART_DEFAULT_DAYS } from '../../src/models/pantry';
import { AddPantryItemScreen } from '../../src/screens';
import { createTestServices } from '../../src/testing/testServices';
import { ThemeProvider } from '../../src/theme';
import { daysFromNow, formatDate } from '../../src/utils';

jest.mock('@react-native-community/datetimepicker', () => ({
  __esModule: true,
  default: () => null,
  DateTimePickerAndroid: { open: jest.fn() },
}));

async function openScreen() {
  const { services } = createTestServices({ onboarded: true, recipes: [] });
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
  return services;
}

const typeName = (name: string) => fireEvent.changeText(screen.getByPlaceholderText(sv.namePlaceholder), name);
const dateOf = (category: keyof typeof SMART_DEFAULT_DAYS) =>
  formatDate(daysFromNow(SMART_DEFAULT_DAYS[category]), 'sv');

it('suggests the category and date for a known name, as a suggestion', async () => {
  await openScreen();
  expect(screen.getByText(sv.chooseCategoryForDate)).toBeTruthy();
  await typeName('Laxfilé');
  expect(screen.getByText(dateOf('fisk'))).toBeTruthy();
  expect(screen.getByText(sv.categorySuggested)).toBeTruthy();
  expect(screen.getByText(sv.dateIsSuggestion)).toBeTruthy();
});

it('leaves everything to the user for a name it does not know', async () => {
  await openScreen();
  await typeName('Surströmming');
  expect(screen.getByText(sv.chooseCategoryForDate)).toBeTruthy();
  expect(screen.queryByText(sv.categorySuggested)).toBeNull();
});

it('takes the suggestion back when the name changes to an unknown one', async () => {
  await openScreen();
  await typeName('Laxfilé');
  await typeName('Surströmming');
  expect(screen.getByText(sv.chooseCategoryForDate)).toBeTruthy();
});

it('follows the name while nothing has been chosen', async () => {
  await openScreen();
  await typeName('Laxfilé');
  await typeName('Mjölk');
  expect(screen.getByText(dateOf('mejeri'))).toBeTruthy();
});

it('never replaces a category the user chose', async () => {
  await openScreen();
  await fireEvent.press(screen.getByText(sv.categories.skafferi));
  await typeName('Laxfilé');
  expect(screen.getByText(dateOf('skafferi'))).toBeTruthy();
  expect(screen.queryByText(sv.categorySuggested)).toBeNull();
});

it('keeps a date moved with the buttons as an offset that follows the category', async () => {
  await openScreen();
  await typeName('Laxfilé');
  await fireEvent.press(screen.getByText(sv.plusWeek));
  expect(screen.getByText(formatDate(daysFromNow(SMART_DEFAULT_DAYS.fisk + 7), 'sv'))).toBeTruthy();
  await typeName('Mjölk');
  expect(screen.getByText(formatDate(daysFromNow(SMART_DEFAULT_DAYS.mejeri + 7), 'sv'))).toBeTruthy();
  expect(screen.getByText(sv.dateFollowedCategory)).toBeTruthy();
  await fireEvent.press(screen.getByText(sv.categories.kött));
  expect(screen.getByText(formatDate(daysFromNow(SMART_DEFAULT_DAYS.kött + 7), 'sv'))).toBeTruthy();
});

it('saves a suggested item with its category and date', async () => {
  const services = await openScreen();
  await typeName('Laxfilé');
  await fireEvent.press(screen.getByText(sv.saveItem));
  const saved = (await services.pantry.list()).find((i) => i.name === 'Laxfilé');
  expect(saved).toMatchObject({ category: 'fisk', expiresAt: daysFromNow(SMART_DEFAULT_DAYS.fisk) });
});
