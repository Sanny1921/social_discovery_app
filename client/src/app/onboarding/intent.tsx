import React, { useEffect, useRef, useState } from 'react';
import { View, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '../../components/ui/AppText';
import { useRouter } from 'expo-router';
import { Colors } from '../../constants/theme';
import Button from '../../components/ui/Button';
import OnboardingHeader from '../../components/onboarding/OnboardingHeader';
import { Users, MessageCircle, Gamepad2, BookOpen, Bike, Heart } from 'lucide-react-native';
import { useOnboarding } from '../../context/OnboardingContext';
import { fetchIntentOptions } from '../../services/matching';
import { saveUserIntents } from '../../services/users';

const INTENT_ICONS: Record<string, typeof Users> = {
  friendship: Users, someone_to_talk_to: MessageCircle, gaming_partner: Gamepad2,
  study_partner: BookOpen, activity_partner: Bike, dating: Heart,
};

export default function IntentScreen() {
  const router = useRouter();
  const onboarding = useOnboarding();
  const [selected, setSelected] = useState<string[]>(onboarding.connectionIntents);
  const [loading, setLoading] = useState(false);
  const [saveError, setSaveError] = useState('');
  const sending = useRef(false);
  const [intentOptions, setIntentOptions] = useState<{ id: string; name: string }[]>([]);
  const [optionsError, setOptionsError] = useState('');
  const loadOptions = async () => {
    setOptionsError('');
    try { setIntentOptions(await fetchIntentOptions()); }
    catch { setOptionsError('Could not load connection intents. Tap to retry.'); }
  };
  useEffect(() => {
    let active = true;
    void fetchIntentOptions().then(options => { if (active) setIntentOptions(options); })
      .catch(() => { if (active) setOptionsError('Could not load connection intents. Tap to retry.'); });
    return () => { active = false; };
  }, []);

  const handleToggle = (label: string) => {
    setSelected((prev) => (prev.includes(label) ? prev.filter((i) => i !== label) : [...prev, label]));
  };

  const isValid = selected.length >= 1;

  const handleContinue = async () => {
    if (!isValid || sending.current) return;
    sending.current = true;
    setLoading(true);
    setSaveError('');
    try {
      await saveUserIntents(selected);
      onboarding.setConnectionIntents(selected);
      router.push('/onboarding/location');
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Could not save your connection intent. Try again.');
    } finally {
      sending.current = false;
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <OnboardingHeader progress={6 / 7} />
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.headerTextSection}>
          <Text style={styles.title}>What kind of connection are you looking for?</Text>
          <Text style={styles.description}>
            We&apos;ll highlight profiles that have the same goal in mind to make connections smoother.
          </Text>
        </View>

        {/* Intent Cards */}
        <View style={styles.list}>
          {optionsError ? <TouchableOpacity onPress={loadOptions}><Text>{optionsError}</Text></TouchableOpacity> : null}
          {intentOptions.map((item) => {
            const isSelected = selected.includes(item.name);
            const Icon = INTENT_ICONS[item.id] || Users;
            return (
              <TouchableOpacity
                key={item.id}
                onPress={() => handleToggle(item.name)}
                activeOpacity={0.8}
                style={[
                  styles.card,
                  isSelected ? styles.cardActive : styles.cardInactive,
                ]}
              >
                <View style={[styles.iconWrapper, isSelected ? styles.iconActive : styles.iconInactive]}>
                  <Icon size={20} color={isSelected ? Colors.white : Colors.pink} />
                </View>
                <Text style={[styles.cardLabel, isSelected && styles.textActive]}>{item.name}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {saveError ? <Text accessibilityRole="alert" style={{ color: '#9E284C' }}>{saveError}</Text> : null}
        <Button
          onPress={handleContinue}
          loading={loading}
          title="Continue"
          disabled={!isValid || loading}
          style={styles.submitBtn}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 40,
  },
  headerTextSection: {
    width: '100%',
    marginBottom: 24,
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
    color: Colors.text,
    marginBottom: 6,
  },
  description: {
    fontSize: 15,
    color: Colors.textSecondary,
    fontWeight: '500',
    lineHeight: 22,
  },
  list: {
    gap: 12,
    marginBottom: 32,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 18,
    borderWidth: 1.5,
    padding: 14,
    gap: 14,
  },
  cardActive: {
    backgroundColor: Colors.white,
    borderColor: Colors.pink,
    shadowColor: Colors.pink,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 3,
  },
  cardInactive: {
    backgroundColor: Colors.white,
    borderColor: Colors.border,
  },
  iconWrapper: {
    width: 40,
    height: 40,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconActive: {
    backgroundColor: Colors.pink,
  },
  iconInactive: {
    backgroundColor: Colors.veryLightPink,
  },
  cardLabel: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
    color: Colors.text,
  },
  textActive: {
    color: Colors.pink,
  },
  submitBtn: {
    width: '100%',
  },
});
