import React from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';
import { Text } from './AppText';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { Colors } from '../../constants/theme';

interface VibeMatchLogoProps {
  size?: number;
  width?: number;
  height?: number;
  color?: string;
  useGradient?: boolean;
  style?: StyleProp<ViewStyle>;
  resizeMode?: string;
  /** Draw only the white V + dot (no rounded-square tile). */
  bare?: boolean;
}

/** App mark: white "V" with a heart-dot (two people meeting) on a pink rounded square. */
export default function VibeMatchLogo({ size = 80, width, height, style, bare = false }: VibeMatchLogoProps) {
  const s = Math.min(width ?? size, height ?? size);
  return (
    <View style={[{ width: s, height: s }, style]}>
      <Svg width={s} height={s} viewBox="0 0 100 100">
        <Defs>
          <LinearGradient id="vmTile" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#FF8DB4" />
            <Stop offset="1" stopColor="#D8317A" />
          </LinearGradient>
        </Defs>
        {!bare && <Rect x="0" y="0" width="100" height="100" rx="26" fill="url(#vmTile)" />}
        <Path
          d="M27 36 L50 68 L73 36"
          stroke="#FFFFFF"
          strokeWidth="11"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
        <Circle cx="50" cy="21" r="6" fill="#FFD3E2" />
      </Svg>
    </View>
  );
}

/** Lowercase "vibematch" wordmark: "vibe" dark, "match" pink. */
export function VibeMatchWordmark({
  size = 34,
  light = false,
  style,
}: {
  size?: number;
  light?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'baseline' }, style]}>
      <Text style={{ fontSize: size, fontWeight: '800', letterSpacing: -1, color: light ? '#FFFFFF' : Colors.text }}>
        vibe
      </Text>
      <Text style={{ fontSize: size, fontWeight: '800', letterSpacing: -1, color: light ? '#FFFFFF' : Colors.pink }}>
        match
      </Text>
    </View>
  );
}
