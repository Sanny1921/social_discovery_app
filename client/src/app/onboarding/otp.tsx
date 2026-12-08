import React, { useState, useRef, useEffect } from 'react';
import { View, StyleSheet, KeyboardAvoidingView, Platform, ScrollView, Alert, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text, TextInput } from '../../components/ui/AppText';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { ArrowRight } from 'lucide-react-native';
import Button from '../../components/ui/Button';
import OnboardingHeader from '../../components/onboarding/OnboardingHeader';
import { verifyOTP, sendOTP, verifyTwoFactor } from '../../services/auth';
import { useOnboarding } from '../../context/OnboardingContext';
import { setOnboardingCompleted } from '../../utils/storage';

const RESEND_SECONDS = 30;

export default function OtpScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const onboarding = useOnboarding();
  const is2FA = params.is2FA === 'true';
  const tempToken = (params.tempToken as string) || '';
  const phone = (params.phone as string) || '';
  const dialCode = (params.dialCode as string) || onboarding.countryCode || '+91';
  const smsDelivered = params.smsDelivered !== 'false';
  const sessionInfo = (params.sessionInfo as string) || '';
  const isTestPhone = params.isTestPhone === 'true' || phone.includes('8298258664');
  const devOtp = (params.devOtp as string) || (isTestPhone ? '123456' : '');

  const [otp, setOtp] = useState<string[]>(() => {
    if (devOtp) {
      const chars = devOtp.replace(/[^0-9]/g, '').slice(0, 6).split('');
      const initial = ['', '', '', '', '', ''];
      chars.forEach((c, i) => (initial[i] = c));
      return initial;
    }
    return ['', '', '', '', '', ''];
  });
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(RESEND_SECONDS);
  const [focusedIndex, setFocusedIndex] = useState<number | null>(0);

  const ref0 = useRef<TextInput>(null);
  const ref1 = useRef<TextInput>(null);
  const ref2 = useRef<TextInput>(null);
  const ref3 = useRef<TextInput>(null);
  const ref4 = useRef<TextInput>(null);
  const ref5 = useRef<TextInput>(null);
  const inputRefs = [ref0, ref1, ref2, ref3, ref4, ref5];

  const applyDigits = (digits: string) => {
    const chars = digits.replace(/[^0-9]/g, '').slice(0, 6).split('');
    const newOtp = ['', '', '', '', '', ''];
    chars.forEach((c, i) => (newOtp[i] = c));
    setOtp(newOtp);
    const nextEmptyIndex = chars.length < 6 ? chars.length : 5;
    inputRefs[nextEmptyIndex].current?.focus();
  };

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [secondsLeft]);

  const handleTextChange = (text: string, index: number) => {
    if (text.length > 1) {
      applyDigits(text);
      return;
    }
    const digit = text.replace(/[^0-9]/g, '');
    const newOtp = [...otp];
    newOtp[index] = digit;
    setOtp(newOtp);

    if (digit && index < 5) {
      inputRefs[index + 1].current?.focus();
    }
  };

  const handleKeyPress = (e: any, index: number) => {
    if (e.nativeEvent.key === 'Backspace') {
      const newOtp = [...otp];
      if (otp[index] === '' && index > 0) {
        newOtp[index - 1] = '';
        setOtp(newOtp);
        inputRefs[index - 1].current?.focus();
      } else {
        newOtp[index] = '';
        setOtp(newOtp);
      }
    }
  };

  const isOtpComplete = otp.every((val) => val.length === 1);
  const enteredOtp = otp.join('');

  const handleVerify = async () => {
    if (!isOtpComplete) return;
    setLoading(true);
    try {
      if (is2FA && tempToken) {
        const res = await verifyTwoFactor(tempToken, enteredOtp);
        if (res.success && res.token) {
          await setOnboardingCompleted(true);
          Alert.alert('Verification Successful', 'Two-step verification completed.');
          router.replace('/talk-now');
        } else {
          Alert.alert('Verification Failed', res.message || 'The OTP code is invalid. Please try again.');
        }
        return;
      }

      const verifyRes = await verifyOTP(`${dialCode}${phone}`, enteredOtp, sessionInfo);
      if (verifyRes && verifyRes.token) {
        if (verifyRes.onboardingCompleted) {
          await setOnboardingCompleted(true);
          Alert.alert('Welcome Back!', `Logged in as ${verifyRes.user?.name || 'User'}`);
          router.replace('/talk-now');
        } else {
          await setOnboardingCompleted(false);
          router.push('/onboarding/email');
        }
      } else {
        Alert.alert('Verification Failed', 'The OTP code is invalid. Please try again.');
      }
    } catch (e: any) {
      console.error(e);
      Alert.alert('Error', e?.message || 'An error occurred during verification.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendCode = async () => {
    if (secondsLeft > 0) return;
    setResending(true);
    try {
      const res = await sendOTP(`${dialCode}${phone}`);
      setSecondsLeft(RESEND_SECONDS);
      Alert.alert(
        res?.smsDelivered ? 'Code Sent' : 'OTP Ready',
        res?.smsDelivered
          ? 'A new 6-digit OTP code has been sent to your number.'
          : 'SMS delivery is not configured yet. Check your server console for the verification code.'
      );
    } catch (e) {
      console.error(e);
    } finally {
      setResending(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <OnboardingHeader progress={2 / 5} />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardView}
      >
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <View style={styles.headerTextSection}>
            <Text style={styles.title}>Enter your verification code</Text>
            <Text style={styles.description}>
              {smsDelivered ? 'We sent a 6-digit code to ' : 'SMS provider not configured. Enter the verification code for '}
              <Text style={styles.phoneHighlight}>
                {is2FA ? phone : `${dialCode} ${phone || 'XXXXX XXXXX'}`}
              </Text>.
            </Text>
            <TouchableOpacity onPress={() => router.back()} activeOpacity={0.7} style={styles.editBtn}>
              <Text style={styles.editPhoneText}>Edit phone number</Text>
            </TouchableOpacity>
          </View>

          {/* Test / Dev Mode Banner */}
          {(!smsDelivered || isTestPhone) && (
            <View style={styles.devHintBox}>
              <View style={{ flex: 1 }}>
                <Text style={styles.devHintTitle}>
                  {isTestPhone ? 'Firebase Test Number' : 'Development Test Mode'}
                </Text>
                <Text style={styles.devHintText}>
                  Code: <Text style={styles.devHintCode}>{devOtp || '123456'}</Text>
                  {isTestPhone ? '\n(Firebase test numbers do not send real SMS)' : ''}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.autoFillBtn}
                onPress={() => applyDigits(devOtp || '123456')}
                activeOpacity={0.7}
              >
                <Text style={styles.autoFillBtnText}>Auto-fill</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* 6 OTP Digit Boxes */}
          <View style={styles.otpGrid}>
            {otp.map((value, index) => (
              <TextInput
                key={index}
                ref={inputRefs[index]}
                keyboardType="number-pad"
                maxLength={6}
                value={value}
                onChangeText={(text) => handleTextChange(text, index)}
                onKeyPress={(e) => handleKeyPress(e, index)}
                onFocus={() => setFocusedIndex(index)}
                onBlur={() => setFocusedIndex(null)}
                style={[
                  styles.otpInput,
                  value ? styles.otpInputFilled : styles.otpInputEmpty,
                  focusedIndex === index && styles.otpInputFocused,
                ]}
                selectTextOnFocus
              />
            ))}
          </View>

          {/* Resend actions */}
          <View style={styles.resendSection}>
            {secondsLeft > 0 ? (
              <Text style={styles.resendText}>
                Resend code in 0:{secondsLeft.toString().padStart(2, '0')}
              </Text>
            ) : (
              <View style={styles.resendRow}>
                <Text style={styles.resendText}>Didn&apos;t receive the code? </Text>
                <TouchableOpacity onPress={handleResendCode} disabled={resending} activeOpacity={0.7}>
                  <Text style={styles.resendHighlight}>{resending ? 'Sending...' : 'Resend'}</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>

          {/* Primary CTA */}
          <Button
            onPress={handleVerify}
            title="Verify"
            disabled={!isOtpComplete}
            loading={loading}
            rightIcon={<ArrowRight size={20} color="#FFFFFF" />}
            style={[styles.submitBtn, isOtpComplete ? styles.activeSubmitBtn : undefined]}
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
    marginBottom: 28,
  },
  title: {
    fontSize: 30,
    fontWeight: '800',
    color: '#2A1020',
    letterSpacing: -0.5,
    lineHeight: 38,
    marginBottom: 10,
  },
  description: {
    fontSize: 15,
    fontWeight: '400',
    color: '#7A6270',
    lineHeight: 22,
    marginBottom: 8,
  },
  phoneHighlight: {
    fontWeight: '600',
    color: '#2A1020',
  },
  editBtn: {
    marginTop: 4,
    alignSelf: 'flex-start',
  },
  editPhoneText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#E8407F',
  },
  otpGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
    gap: 8,
    marginVertical: 12,
  },
  otpInput: {
    flex: 1,
    minWidth: 0,
    maxWidth: 60,
    aspectRatio: 1,
    borderRadius: 12,
    borderWidth: 1.5,
    fontSize: 22,
    fontWeight: '700',
    textAlign: 'center',
    color: '#2A1020',
  },
  otpInputEmpty: {
    backgroundColor: '#FFFFFF',
    borderColor: '#F7C6D8',
  },
  otpInputFilled: {
    backgroundColor: '#FFFFFF',
    borderColor: '#E8407F',
  },
  otpInputFocused: {
    backgroundColor: '#FFFFFF',
    borderColor: '#E8407F',
    borderWidth: 2,
    shadowColor: '#E8407F',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 3,
  },
  resendSection: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 28,
    marginBottom: 36,
    width: '100%',
  },
  resendRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  resendText: {
    fontSize: 14,
    color: '#7A6270',
    fontWeight: '500',
  },
  resendHighlight: {
    fontSize: 14,
    fontWeight: '700',
    color: '#E8407F',
  },
  submitBtn: {
    width: '100%',
    height: 56,
    borderRadius: 28,
  },
  activeSubmitBtn: {
    shadowColor: '#E8407F',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 6,
  },
  devHintBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF1F5',
    borderWidth: 1,
    borderColor: '#FFD1DC',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 20,
  },
  devHintTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#E8407F',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  devHintText: {
    fontSize: 14,
    color: '#4B5563',
    marginTop: 2,
  },
  devHintCode: {
    fontSize: 15,
    fontWeight: '800',
    color: '#2A1020',
  },
  autoFillBtn: {
    backgroundColor: '#E8407F',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    marginLeft: 12,
  },
  autoFillBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
});
