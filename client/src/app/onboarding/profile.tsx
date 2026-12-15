import React, { useState, useRef } from 'react';
import { View, StyleSheet, KeyboardAvoidingView, Platform, ScrollView, TouchableOpacity, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text, TextInput } from '../../components/ui/AppText';
import { useRouter } from 'expo-router';
import Button from '../../components/ui/Button';
import OnboardingHeader from '../../components/onboarding/OnboardingHeader';
import { useOnboarding } from '../../context/OnboardingContext';
import { updateBasicProfile } from '../../services/users';

const MIN_AGE = 18;

export default function ProfileInfoScreen() {
  const router = useRouter();
  const onboarding = useOnboarding();
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);
  const sending = useRef(false);
  const [saveError, setSaveError] = useState('');

  // Date of birth
  const [day, setDay] = useState('');
  const [month, setMonth] = useState('');
  const [year, setYear] = useState('');

  // Gender selection
  // Shown as Man / Woman / Other; values sent to the backend are unchanged (Other = Non-binary).
  const genderOptions = [
    { label: 'Man', value: 'Man' },
    { label: 'Woman', value: 'Woman' },
    { label: 'Other', value: 'Non-binary' },
  ];
  const [selectedGender, setSelectedGender] = useState('');

  // Focus states for micro-interactions
  const [focusedField, setFocusedField] = useState<'name' | 'day' | 'month' | 'year' | null>(null);

  // Input refs for tap-anywhere focus and auto-advance
  const nameRef = useRef<TextInput>(null);
  const dayRef = useRef<TextInput>(null);
  const monthRef = useRef<TextInput>(null);
  const yearRef = useRef<TextInput>(null);

  const getDobError = (): string | null => {
    if (day.length !== 2 || month.length !== 2 || year.length !== 4) {
      return 'Enter a complete date (DD / MM / YYYY).';
    }
    const d = Number(day);
    const m = Number(month);
    const y = Number(year);
    const today = new Date();
    const dob = new Date(y, m - 1, d);
    if (dob.getDate() !== d || dob.getMonth() !== m - 1 || dob.getFullYear() !== y || dob > today) {
      return 'Please enter a valid date (DD / MM / YYYY).';
    }
    let age = today.getFullYear() - y;
    if (today.getMonth() < m - 1 || (today.getMonth() === m - 1 && today.getDate() < d)) age--;
    return age >= MIN_AGE ? null : 'You must be at least 18 years old to join VibeMatch.';
  };

  const eligibilityError = getDobError();
  const dobError = year.length === 4 && month.length === 2 && day.length === 2 ? eligibilityError : null;
  const isValid = name.trim().length >= 2 && !eligibilityError && selectedGender !== '';

  const handleContinue = async () => {
    if (!isValid || sending.current) return;
    sending.current = true;
    setLoading(true);
    setSaveError('');
    try {
      const formattedDob = `${year}-${month}-${day}`;
      await updateBasicProfile({ name: name.trim(), dateOfBirth: formattedDob, gender: selectedGender });
      onboarding.setBasicProfile({ name: name.trim(), day, month, year, gender: selectedGender });
      router.push('/onboarding/photos');
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Could not save your profile. Try again.');
    } finally {
      sending.current = false;
      setLoading(false);
    }
  };

  const handleDayChange = (val: string) => {
    const cleaned = val.replace(/[^0-9]/g, '');
    setDay(cleaned);
    if (cleaned.length === 2) {
      monthRef.current?.focus();
    }
  };

  const handleMonthChange = (val: string) => {
    const cleaned = val.replace(/[^0-9]/g, '');
    setMonth(cleaned);
    if (cleaned.length === 2) {
      yearRef.current?.focus();
    }
  };

  const handleYearChange = (val: string) => {
    const cleaned = val.replace(/[^0-9]/g, '');
    setYear(cleaned);
  };

  const handleMonthKeyPress = (e: any) => {
    if (e.nativeEvent.key === 'Backspace' && month === '') {
      dayRef.current?.focus();
    }
  };

  const handleYearKeyPress = (e: any) => {
    if (e.nativeEvent.key === 'Backspace' && year === '') {
      monthRef.current?.focus();
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <OnboardingHeader progress={4 / 5} />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.keyboardView}
      >
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <View style={styles.headerTextSection}>
            <Text style={styles.title}>Tell us about you</Text>
            <Text style={styles.description}>
              This helps us find your people.
            </Text>
          </View>

          {/* First Name Field */}
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>First name</Text>
            <Pressable
              onPress={() => nameRef.current?.focus()}
              style={[
                styles.inputWrapper,
                focusedField === 'name' && styles.inputWrapperFocused,
              ]}
            >
              <TextInput
                ref={nameRef}
                placeholder="What should we call you?"
                placeholderTextColor="#C9A9B8"
                value={name}
                onChangeText={setName}
                onFocus={() => setFocusedField('name')}
                onBlur={() => setFocusedField(null)}
                style={styles.textInput}
                editable={true}
              />
            </Pressable>
          </View>

          {/* Date of Birth Field */}
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Date of birth</Text>
            <View style={styles.dobContainer}>
              <Pressable
                onPress={() => dayRef.current?.focus()}
                style={[
                  styles.inputWrapper,
                  styles.dobWrapper,
                  focusedField === 'day' && styles.inputWrapperFocused,
                ]}
              >
                <TextInput
                  ref={dayRef}
                  placeholder="DD"
                  placeholderTextColor="#C9A9B8"
                  keyboardType="number-pad"
                  maxLength={2}
                  value={day}
                  onChangeText={handleDayChange}
                  onFocus={() => setFocusedField('day')}
                  onBlur={() => setFocusedField(null)}
                  style={styles.textInputCentered}
                  editable={true}
                />
              </Pressable>

              <Pressable
                onPress={() => monthRef.current?.focus()}
                style={[
                  styles.inputWrapper,
                  styles.dobWrapper,
                  focusedField === 'month' && styles.inputWrapperFocused,
                ]}
              >
                <TextInput
                  ref={monthRef}
                  placeholder="MM"
                  placeholderTextColor="#C9A9B8"
                  keyboardType="number-pad"
                  maxLength={2}
                  value={month}
                  onChangeText={handleMonthChange}
                  onKeyPress={handleMonthKeyPress}
                  onFocus={() => setFocusedField('month')}
                  onBlur={() => setFocusedField(null)}
                  style={styles.textInputCentered}
                  editable={true}
                />
              </Pressable>

              <Pressable
                onPress={() => yearRef.current?.focus()}
                style={[
                  styles.inputWrapper,
                  styles.dobYearWrapper,
                  focusedField === 'year' && styles.inputWrapperFocused,
                ]}
              >
                <TextInput
                  ref={yearRef}
                  placeholder="YYYY"
                  placeholderTextColor="#C9A9B8"
                  keyboardType="number-pad"
                  maxLength={4}
                  value={year}
                  onChangeText={handleYearChange}
                  onKeyPress={handleYearKeyPress}
                  onFocus={() => setFocusedField('year')}
                  onBlur={() => setFocusedField(null)}
                  style={styles.textInputCentered}
                  editable={true}
                />
              </Pressable>
            </View>
            {dobError ? (
              <Text style={styles.errorText}>{dobError}</Text>
            ) : !eligibilityError ? (
              <Text style={styles.validText}>Age verified: 18+ ✓</Text>
            ) : (
              <Text style={styles.hintText}>You must be 18 or older to use VibeMatch.</Text>
            )}
          </View>

          {/* Gender selection */}
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>I am</Text>
            <View style={styles.genderGrid}>
              {genderOptions.map(({ label, value }) => {
                const isSelected = selectedGender === value;
                return (
                  <TouchableOpacity
                    key={value}
                    onPress={() => setSelectedGender(value)}
                    activeOpacity={0.8}
                    style={[
                      styles.genderButton,
                      isSelected ? styles.genderButtonActive : styles.genderButtonInactive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.genderText,
                        isSelected ? styles.genderTextActive : styles.genderTextInactive,
                      ]}
                    >
                      {label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <TouchableOpacity onPress={() => setSelectedGender('Prefer not to say')} activeOpacity={0.7}>
              <Text style={[styles.preferText, selectedGender === 'Prefer not to say' && styles.preferTextActive]}>
                {selectedGender === 'Prefer not to say' ? 'Prefer not to say ✓' : 'Prefer not to say'}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Primary CTA */}
          {saveError ? <Text accessibilityRole="alert" style={styles.errorText}>{saveError}</Text> : null}
          <Button
            onPress={handleContinue}
            loading={loading}
            title="Continue"
            disabled={!isValid || loading}
                        style={[styles.submitBtn, isValid ? styles.activeSubmitBtn : undefined]}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFF1F5',
  },
  keyboardView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 24,
    paddingTop: 28,
    paddingBottom: 40,
  },
  headerTextSection: {
    width: '100%',
    marginBottom: 24,
  },
  title: {
    fontSize: 32,
    fontWeight: '800',
    color: '#2A1020',
    letterSpacing: -0.6,
    lineHeight: 40,
    marginBottom: 8,
  },
  description: {
    fontSize: 15,
    fontWeight: '400',
    color: '#7A6270',
    lineHeight: 22,
  },
  section: {
    width: '100%',
    marginBottom: 22,
  },
  sectionLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#2A1020',
    marginBottom: 8,
  },
  inputWrapper: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#F7C6D8',
    borderRadius: 16,
    height: 58,
    paddingHorizontal: 18,
    justifyContent: 'center',
  },
  inputWrapperFocused: {
    backgroundColor: '#FFFFFF',
    borderColor: '#E8407F',
    borderWidth: 2,
  },
  textInput: {
    fontSize: 16,
    fontWeight: '600',
    color: '#2A1020',
    height: 48,
    width: '100%',
  },
  dobContainer: {
    flexDirection: 'row',
    gap: 10,
  },
  dobWrapper: {
    flex: 1,
    paddingHorizontal: 0,
  },
  dobYearWrapper: {
    flex: 1.4,
    paddingHorizontal: 0,
  },
  textInputCentered: {
    fontSize: 17,
    fontWeight: '700',
    color: '#2A1020',
    textAlign: 'center',
    height: 48,
    width: '100%',
  },
  genderGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  preferText: {
    marginTop: 12,
    fontSize: 14,
    fontWeight: '600',
    color: '#B79AA8',
  },
  preferTextActive: {
    color: '#E8407F',
  },
  genderButton: {
    height: 50,
    borderRadius: 25,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
    flex: 1,
    paddingHorizontal: 8,
  },
  genderButtonActive: {
    backgroundColor: '#E8407F',
    borderColor: '#E8407F',
  },
  genderButtonInactive: {
    backgroundColor: '#FFFFFF',
    borderColor: '#F7C6D8',
  },
  genderText: {
    fontSize: 16,
    fontWeight: '600',
  },
  genderTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  genderTextInactive: {
    color: '#2A1020',
  },
  submitBtn: {
    width: '100%',
    height: 56,
    borderRadius: 28,
    marginTop: 28,
  },
  activeSubmitBtn: {
    shadowColor: '#E8407F',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 6,
  },
  errorText: {
    fontSize: 13,
    color: '#EF4444',
    fontWeight: '600',
    marginTop: 8,
  },
  validText: {
    fontSize: 13,
    color: '#10B981',
    fontWeight: '700',
    marginTop: 8,
  },
  hintText: {
    fontSize: 13,
    color: '#B79AA8',
    fontWeight: '500',
    marginTop: 8,
  },
});
