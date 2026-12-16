import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { D } from '../../constants/design';

interface Props {
  value: boolean;
  onValueChange: (next: boolean) => void;
  disabled?: boolean;
  accessibilityLabel?: string;
}

/**
 * One switch for the whole app. React Native's own Switch draws its own colours
 * per platform (the web build showed a teal thumb that ignored the brand), so
 * this draws the track and knob itself: identical on Android, iOS and web.
 *
 * On: pink tint track with a hairline pink border and the brand pink knob.
 * Off: neutral track with a white knob.
 */
export default function ToggleSwitch({ value, onValueChange, disabled = false, accessibilityLabel }: Props) {
  return (
    <Pressable
      onPress={() => { if (!disabled) onValueChange(!value); }}
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      accessibilityLabel={accessibilityLabel}
      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      style={[styles.track, value ? styles.trackOn : styles.trackOff, disabled && styles.trackDisabled]}
    >
      <View style={[styles.knob, value ? styles.knobOn : styles.knobOff]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: {
    width: 46,
    height: 28,
    borderRadius: 999,
    padding: 3,
    justifyContent: 'center',
    borderWidth: 1.5,
  },
  trackOn: {
    backgroundColor: D.pink50,
    borderColor: D.pink100,
    alignItems: 'flex-end',
  },
  trackOff: {
    backgroundColor: D.switchOff,
    borderColor: D.switchOff,
    alignItems: 'flex-start',
  },
  trackDisabled: { opacity: 0.5 },
  knob: {
    width: 19,
    height: 19,
    borderRadius: 999,
  },
  knobOn: {
    backgroundColor: D.pink,
  },
  knobOff: {
    backgroundColor: '#FFFFFF',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(26,17,25,0.12)',
  },
});
