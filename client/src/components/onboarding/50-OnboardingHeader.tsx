import React from 'react';
import { View, StyleSheet, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { Colors, Gradients } from '../../constants/theme';
import { LinearGradient } from 'expo-linear-gradient';

interface OnboardingHeaderProps {
  progress: number; // Decimal progress value between 0 and 1 (e.g. 0.4 for 40%)
  onBackPress?: () => void;
  hideBack?: boolean;
}

const SEGMENTS = 5;

export default function OnboardingHeader({ progress, onBackPress, hideBack }: OnboardingHeaderProps) {
  const router = useRouter();

  const handleBack = () => {
    if (onBackPress) {
      onBackPress();
    } else {
      router.back();
    }
  };

  const filled = Math.max(0, Math.min(SEGMENTS, Math.round(progress * SEGMENTS)));

  return (
    <View style={styles.container}>
      {!hideBack && (
        <TouchableOpacity onPress={handleBack} style={styles.backButton} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <ArrowLeft size={20} color={Colors.darkPink} />
        </TouchableOpacity>
      )}
      <View style={styles.segments}>
        {Array.from({ length: SEGMENTS }).map((_, i) =>
          i < filled ? (
            <LinearGradient
              key={i}
              colors={Gradients.brand}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.segment}
            />
          ) : (
            <View key={i} style={[styles.segment, styles.segmentEmpty]} />
          )
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    height: 64,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 24,
    backgroundColor: Colors.background,
  },
  backButton: {
    marginRight: 12,
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  segments: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
  },
  segment: {
    flex: 1,
    height: 5,
    borderRadius: 3,
  },
  segmentEmpty: {
    backgroundColor: Colors.inactiveProgress,
  },
});
