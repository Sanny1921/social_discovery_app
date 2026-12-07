import React, { useEffect, useState } from 'react';
import { View, StyleSheet, Animated } from 'react-native';
import { Text } from '../components/ui/AppText';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Gradients } from '../constants/theme';
import VibeMatchLogo, { VibeMatchWordmark } from '../components/ui/VibeMatchLogo';
import { getAccessToken, getUserCache, isOnboardingCompleted, clearAuthStorage } from '../utils/storage';
import { DEMO_MODE } from '../config/demo';
import { fetchUserProfile } from '../services/users';

export default function SplashScreen() {
  const router = useRouter();
  const [scaleAnim] = useState(() => new Animated.Value(1));
  const [opacityAnim] = useState(() => new Animated.Value(0));

  useEffect(() => {
    // Fade in text and logo
    Animated.timing(opacityAnim, {
      toValue: 1,
      duration: 800,
      useNativeDriver: true,
    }).start();

    // Loop heartbeat animation
    Animated.loop(
      Animated.sequence([
        Animated.timing(scaleAnim, {
          toValue: 1.08,
          duration: 400,
          useNativeDriver: true,
        }),
        Animated.timing(scaleAnim, {
          toValue: 0.96,
          duration: 350,
          useNativeDriver: true,
        }),
        Animated.timing(scaleAnim, {
          toValue: 1.03,
          duration: 400,
          useNativeDriver: true,
        }),
        Animated.timing(scaleAnim, {
          toValue: 1,
          duration: 450,
          useNativeDriver: true,
        }),
      ])
    ).start();

    let isMounted = true;

    // Check existing session while splash animates
    const determineNextScreen = async () => {
      if (DEMO_MODE) return '/talk-now';
      try {
        const completed = await isOnboardingCompleted();
        const token = await getAccessToken();
        if (token && token !== 'mock-otp-token') {
          const profile = (await fetchUserProfile()) || (await getUserCache());
          if (profile) {
            const hasRealName =
              !!profile.name && !profile.name.startsWith('VibeUser_') && !profile.name.startsWith('Vibe_');
            if (completed && hasRealName) return '/talk-now';
            // Logged in but onboarding unfinished: resume instead of wiping the session
            return '/onboarding/profile';
          }
        }
        // No usable session: clean any dummy/stale tokens
        await clearAuthStorage();
      } catch (err) {
        console.warn('[SplashScreen] Session restore error:', err);
      }
      return '/intro';
    };

    const timer = setTimeout(async () => {
      const destination = await determineNextScreen();
      if (isMounted) {
        router.replace(destination as any);
      }
    }, 2200);

    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
  }, [scaleAnim, opacityAnim, router]);

  return (
    <LinearGradient colors={Gradients.brand} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={styles.container}>
      <View style={styles.circleTop} />
      <View style={styles.circleBottom} />
      <Animated.View style={[styles.content, { opacity: opacityAnim, transform: [{ scale: scaleAnim }] }]}>
        <View style={styles.logoContainer}>
          <VibeMatchLogo size={116} />
        </View>
        <VibeMatchWordmark size={40} light style={styles.wordmark} />
        <Text style={styles.tagline}>Hyperlocal vibes for the next generation</Text>
      </Animated.View>
      <View style={styles.dots}>
        <View style={[styles.dot, styles.dotActive]} />
        <View style={styles.dot} />
        <View style={styles.dot} />
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  circleTop: {
    position: 'absolute',
    top: -80,
    right: -90,
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: 'rgba(255,255,255,0.10)',
  },
  circleBottom: {
    position: 'absolute',
    bottom: -90,
    left: -100,
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  content: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoContainer: {
    borderRadius: 30,
    shadowColor: '#7A0F40',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 10,
  },
  wordmark: {
    marginTop: 22,
  },
  tagline: {
    fontSize: 15,
    color: 'rgba(255,255,255,0.92)',
    fontWeight: '500',
    marginTop: 12,
    textAlign: 'center',
  },
  dots: {
    position: 'absolute',
    bottom: 56,
    flexDirection: 'row',
    gap: 8,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.45)',
  },
  dotActive: {
    backgroundColor: '#FFFFFF',
  },
});
