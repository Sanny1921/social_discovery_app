import React from 'react';
import {
  Platform,
  StyleSheet,
  Text as RNText,
  TextInput as RNTextInput,
  TextProps,
  TextInputProps,
  TextStyle,
} from 'react-native';

/** Font files are loaded in app/_layout.tsx (Carlito, same look as the design mockups). */
export const FONT_FILES = {
  'Carlito-Regular': require('../../../assets/fonts/Carlito-Regular.ttf'),
  'Carlito-Bold': require('../../../assets/fonts/Carlito-Bold.ttf'),
  'Carlito-Italic': require('../../../assets/fonts/Carlito-Italic.ttf'),
  'Carlito-BoldItalic': require('../../../assets/fonts/Carlito-BoldItalic.ttf'),
};

// Carlito is a bit smaller than the system font at the same size, so scale up slightly.
const FONT_SCALE = 1.08;

function withFont(style: any): TextStyle {
  const flat = (StyleSheet.flatten(style) || {}) as TextStyle;
  if (flat.fontFamily && (flat.fontFamily.startsWith('Carlito') || flat.fontFamily === 'monospace')) return flat;
  const w = String(flat.fontWeight ?? '400');
  const bold = w === 'bold' || parseInt(w, 10) >= 600;
  const italic = flat.fontStyle === 'italic';
  const family = bold ? (italic ? 'Carlito-BoldItalic' : 'Carlito-Bold') : italic ? 'Carlito-Italic' : 'Carlito-Regular';
  const next: TextStyle = { ...flat, fontFamily: family };
  // Drop weight/style instead of setting 'normal': on Android an explicit
  // fontWeight next to a custom fontFamily can trigger synthetic (faux) bold,
  // which renders as smudged, double-outlined text.
  delete next.fontWeight;
  delete next.fontStyle;
  // Android pads text vertically, which clips button labels; keep sizes whole
  // so glyphs do not blur from fractional rendering.
  if (Platform.OS === 'android') next.includeFontPadding = false;
  if (typeof flat.fontSize === 'number') next.fontSize = Math.round(flat.fontSize * FONT_SCALE);
  if (typeof flat.lineHeight === 'number') next.lineHeight = Math.round(flat.lineHeight * FONT_SCALE);
  return next;
}

export const Text = React.forwardRef<RNText, TextProps>(function Text({ style, ...rest }, ref) {
  return <RNText ref={ref} {...rest} style={withFont(style)} />;
});

export const TextInput = React.forwardRef<RNTextInput, TextInputProps>(function TextInput({ style, ...rest }, ref) {
  const f: any = withFont(style);
  if (Platform.OS === 'web') f.outlineStyle = 'none';
  return <RNTextInput ref={ref} {...rest} style={f} />;
});
export type TextInput = RNTextInput;
