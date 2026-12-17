import React, { createContext, ReactNode, useContext, useEffect, useMemo } from 'react';
import { Appearance, ImageStyle, StyleSheet, TextStyle, useColorScheme, ViewStyle } from 'react-native';
import { ThemePreference } from '../models/types';
import { useThemeViewModel } from '../viewmodels/useThemeViewModel';
import { Colors, ColorScheme, PALETTES } from './colors';

interface Theme {
  colors: Colors;
  /** The scheme on screen, after resolving `system`. */
  scheme: ColorScheme;
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
}

const ThemeContext = createContext<Theme | null>(null);

/** Must sit inside ServicesProvider. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const { preference, setPreference } = useThemeViewModel();
  const systemScheme = useColorScheme();
  // Makes Alert dialogs and the keyboard match; 'auto' hands control back to the phone.
  // While overridden, useColorScheme reports the override; after 'auto' the native change
  // event delivers the phone's own setting.
  useEffect(() => {
    // react-native-web has no setColorScheme.
    Appearance.setColorScheme?.(preference === 'system' ? 'auto' : preference);
  }, [preference]);
  const resolved = preference === 'system' ? systemScheme : preference;
  const scheme: ColorScheme = resolved === 'dark' ? 'dark' : 'light';
  const value = useMemo(
    () => ({ colors: PALETTES[scheme], scheme, preference, setPreference }),
    [scheme, preference, setPreference],
  );
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  const theme = useContext(ThemeContext);
  if (!theme) throw new Error('useTheme must be used inside <ThemeProvider>');
  return theme;
}

/** Like StyleSheet.create, but returns a hook giving the sheet for the current scheme. */
export function makeStyles<T extends Record<string, ViewStyle | TextStyle | ImageStyle>>(
  factory: (colors: Colors) => T,
) {
  const sheets = {
    light: StyleSheet.create(factory(PALETTES.light)),
    dark: StyleSheet.create(factory(PALETTES.dark)),
  };
  return function useStyles() {
    return sheets[useTheme().scheme];
  };
}
