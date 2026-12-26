// Icon fonts load through expo-asset, which is nested under expo and not
// resolvable from Jest. Icons carry no behavior, so render them as nothing.
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));

// The phone is Swedish unless a test sets globalThis.mockPhoneLanguage.
jest.mock('expo-localization', () => ({
  useLocales: () => [{ languageCode: (globalThis as { mockPhoneLanguage?: string }).mockPhoneLanguage ?? 'sv' }],
}));

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
