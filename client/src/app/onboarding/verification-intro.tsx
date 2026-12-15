import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Shield } from 'lucide-react-native';
import Button from '../../components/ui/Button';
import { Text } from '../../components/ui/AppText';
import { Colors } from '../../constants/theme';
import OnboardingHeader from '../../components/onboarding/OnboardingHeader';

export default function VerificationIntroScreen() {
  const router = useRouter();
  return (
    <SafeAreaView style={styles.container}>
      <OnboardingHeader progress={1} />
      <View style={styles.content}>
        <Shield size={48} color={Colors.pink} />
        <Text style={styles.title}>Face verification is unavailable</Text>
        <Text style={styles.description}>
          You can continue without a verified badge. VibeMatch won’t open your camera or collect a selfie in this flow.
        </Text>
        <Button
          title="Continue without verification"
          onPress={() => router.replace('/onboarding/profile-complete')}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  content: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 24, paddingHorizontal: 24 },
  title: { fontSize: 25, fontWeight: '700', color: Colors.text, textAlign: 'center' },
  description: { fontSize: 16, color: Colors.text, textAlign: 'center' },
});
