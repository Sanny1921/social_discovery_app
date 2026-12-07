import { Platform } from 'react-native';

const lightTheme = {
  background: '#FFF1F5',
  text: '#2A1020',
  textSecondary: '#7A6270',
  textMuted: '#B79AA8',
  pink: '#E8407F',
  primary: '#E8407F',
  secondaryPink: '#FF7AA8',
  surface: '#FFFFFF',
  darkPink: '#C2286A',
  lightPink: '#FFE4EC',
  veryLightPink: '#FFF1F5',
  inactiveProgress: '#F9CFDD',
  success: '#35C759',
  successLight: '#E5F9EA',
  border: '#F7C6D8',
  white: '#FFFFFF',
  purple: '#C2286A',
  backgroundElement: '#FFE4EC',
  backgroundSelected: '#FFE4EC',
} as const;

const darkTheme = {
  ...lightTheme,
} as const;

export const Colors = {
  ...lightTheme,
  light: lightTheme,
  dark: darkTheme,
} as const;

export type ThemeColor = keyof typeof lightTheme;

export const Fonts = Platform.select({
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
}) ?? {
  sans: 'normal',
  serif: 'serif',
  rounded: 'normal',
  mono: 'monospace',
};

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const MaxContentWidth = 800;
export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;

/** Brand gradient used by buttons, headers and full-bleed pink screens. */
export const Gradients = {
  brand: ['#FF7AA8', '#C2286A'] as const,
  brandSoft: ['#FF7AA8', '#E8407F'] as const,
  avatar: ['#FBB0CA', '#F0508C'] as const,
};
