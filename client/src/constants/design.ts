import { Platform, StyleSheet, type TextStyle } from 'react-native';

/**
 * Design tokens from the approved VibeMatch refresh. Keep every screen on these
 * values so the four screens stay consistent.
 */
export const D = {
  ink: '#1A1119',
  ink2: '#463A47',
  muted: '#786C77',
  muted2: '#9C909A',
  pink: '#E8407F',
  pink600: '#C92664',
  pink50: '#FDEEF3',
  pink100: '#F9D7E3',
  bg: '#FBF7F8',
  surface: '#FFFFFF',
  line: '#EFE5E9',
  green: '#1E9E6A',
  switchOff: '#DCD2D8',
} as const;

export const R = { xs: 8, sm: 10, md: 12, lg: 16, xl: 20, pill: 999 } as const;

export const SP = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24 } as const;

/** Elevation 1 for cards and header buttons. */
export const cardShadow = Platform.select({
  ios: { shadowColor: D.ink, shadowOpacity: 0.05, shadowRadius: 2, shadowOffset: { width: 0, height: 1 } },
  android: { elevation: 1 },
  default: { shadowColor: D.ink, shadowOpacity: 0.05, shadowRadius: 2, shadowOffset: { width: 0, height: 1 } },
});

/** Elevation 2 for the photo card. */
export const photoShadow = Platform.select({
  ios: { shadowColor: D.ink, shadowOpacity: 0.28, shadowRadius: 14, shadowOffset: { width: 0, height: 12 } },
  android: { elevation: 3 },
  default: { shadowColor: D.ink, shadowOpacity: 0.28, shadowRadius: 14, shadowOffset: { width: 0, height: 12 } },
});

/** Pink primary button glow. */
export const primaryShadow = Platform.select({
  ios: { shadowColor: D.pink, shadowOpacity: 0.55, shadowRadius: 11, shadowOffset: { width: 0, height: 10 } },
  android: { elevation: 4 },
  default: {},
});

export const T = {
  display: { fontSize: 25, lineHeight: 30, fontWeight: '700', letterSpacing: -0.55, color: D.ink } as TextStyle,
  title: { fontSize: 21, lineHeight: 26, fontWeight: '700', letterSpacing: -0.45, color: D.ink } as TextStyle,
  screenTitle: { fontSize: 20, lineHeight: 26, fontWeight: '700', letterSpacing: -0.4, color: D.ink } as TextStyle,
  headline: { fontSize: 15.5, lineHeight: 20, fontWeight: '600', letterSpacing: -0.2, color: D.ink } as TextStyle,
  rowTitle: { fontSize: 14.5, lineHeight: 18, fontWeight: '600', letterSpacing: -0.1, color: D.ink } as TextStyle,
  body: { fontSize: 14, lineHeight: 20, fontWeight: '400', color: D.ink2 } as TextStyle,
  small: { fontSize: 12.5, lineHeight: 16, fontWeight: '400', color: D.muted } as TextStyle,
  caption: { fontSize: 11, lineHeight: 14, fontWeight: '500', color: D.muted2 } as TextStyle,
  eyebrow: {
    fontSize: 11, lineHeight: 14, fontWeight: '700', letterSpacing: 0.82,
    textTransform: 'uppercase', color: D.muted,
  } as TextStyle,
};

/** White card: hairline plus a soft shadow, so it holds up with shadows off. */
export const card = {
  backgroundColor: D.surface,
  borderRadius: R.lg,
  borderWidth: StyleSheet.hairlineWidth,
  borderColor: D.line,
  ...cardShadow,
} as const;

export const pill = {
  height: 32,
  paddingHorizontal: 16,
  borderRadius: R.pill,
  alignItems: 'center',
  justifyContent: 'center',
} as const;
