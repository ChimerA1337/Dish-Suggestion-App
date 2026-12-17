// Icon fonts load through expo-asset, which is nested under expo and not
// resolvable from Jest. Icons carry no behavior, so render them as nothing.
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
