export interface Colors {
  background: string;
  surface: string;
  subtle: string;
  border: string;
  borderSubtle: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  /** Fills that carry `onPrimary` text. */
  primary: string;
  /** Green text, icons, outlines and spinners. */
  accent: string;
  primaryTint: string;
  onPrimaryTint: string;
  // danger, warning and accent get alpha hex appended, so they must be 6-digit hex.
  danger: string;
  dangerTint: string;
  warning: string;
  onPrimary: string;
}

export type ColorScheme = 'light' | 'dark';

export const PALETTES: Record<ColorScheme, Colors> = {
  light: {
    background: '#f5f5f5',
    surface: '#ffffff',
    subtle: '#f0f0f0',
    border: '#bbbbbb',
    borderSubtle: '#e0e0e0',
    text: '#222222',
    textSecondary: '#555555',
    textMuted: '#777777',
    primary: '#2e7d32',
    accent: '#2e7d32',
    primaryTint: '#e8f5e9',
    onPrimaryTint: '#1b5e20',
    danger: '#d32f2f',
    dangerTint: '#fdecea',
    warning: '#8f5b00',
    onPrimary: '#ffffff',
  },
  dark: {
    background: '#121212',
    surface: '#1e1e1e',
    subtle: '#2c2c2c',
    border: '#555555',
    borderSubtle: '#3a3a3a',
    text: '#f0f0f0',
    textSecondary: '#c0c0c0',
    textMuted: '#9a9a9a',
    primary: '#2e7d32',
    accent: '#81c784',
    primaryTint: '#1f3a22',
    onPrimaryTint: '#a5d6a7',
    danger: '#ef9a9a',
    dangerTint: '#3b1f1f',
    warning: '#ffca28',
    onPrimary: '#ffffff',
  },
};
