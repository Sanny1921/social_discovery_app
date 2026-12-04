import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Pressable,
  Alert,
  TouchableOpacity,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Mail, Shield, ArrowRight, CheckCircle2 } from 'lucide-react-native';
import Button from '../../components/ui/Button';
import OnboardingHeader from '../../components/onboarding/OnboardingHeader';
import { sendEmailOTP, verifyEmailOTP } from '../../services/auth';
import { useOnboarding } from '../../context/OnboardingContext';

const RESEND_SECONDS = 30;

export default function EmailOnboardingScreen() {
  const router = useRouter();
  const onboarding = useOnboarding();

  const [step, setStep] = useState<'input' | 'verify'>('input');
  const [email, setEmail] = useState(onboarding.email || '');
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [devOtp, setDevOtp] = useState<string>('');
  const [emailDelivered, setEmailDelivered] = useState(true);
  const [secondsLeft, setSecondsLeft] = useState(RESEND_SECONDS);
  const [isFocused, setIsFocused] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState<number | null>(0);

  const emailInputRef = useRef<TextInput>(null);

  // OTP 6 input refs
  const ref0 = useRef<TextInput>(null);
  const ref1 = useRef<TextInput>(null);
  const ref2 = useRef<TextInput>(null);
  const ref3 = useRef<TextInput>(null);
  const ref4 = useRef<TextInput>(null);
  const ref5 = useRef<TextInput>(null);
  const inputRefs = [ref0, ref1, ref2, ref3, ref4, ref5];

  useEffect(() => {
    if (step !== 'verify' || secondsLeft <= 0) return;
    const timer = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [step, secondsLeft]);

  const isValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const isOtpComplete = otp.every((val) => val.length === 1);
  const enteredOtp = otp.join('');

  const handleSendCode = async () => {
    if (!isValidEmail) return;
    setLoading(true);
    try {
      const res = await sendEmailOTP(email.trim());
      onboarding.setEmail(email.trim());
      setEmailDelivered(res?.emailDelivered !== false);
      setDevOtp(res?.otp || '123456');
      setStep('verify');
      setSecondsLeft(RESEND_SECONDS);
    } catch (e: any) {
      console.error(e);
      Alert.alert('Error', e?.message || 'Unable to send email code. Please check your email address.');
    } finally {
      setLoading(false);
    }
  };

  const applyDigits = (digits: string) => {
    const chars = digits.replace(/[^0-9]/g, '').slice(0, 6).split('');
    const newOtp = ['', '', '', '', '', ''];
    chars.forEach((c, i) => (newOtp[i] = c));
    setOtp(newOtp);
    const nextEmptyIndex = chars.length < 6 ? chars.length : 5;
    inputRefs[nextEmptyIndex].current?.focus();
  };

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

  const handleVerify = async () => {
    if (!isOtpComplete) return;
    setLoading(true);
    try {
      const res = await verifyEmailOTP(email.trim(), enteredOtp);
      if (res && res.token) {
        onboarding.setEmail(email.trim());
        router.push('/onboarding/profile');
      } else {
        Alert.alert('Verification Failed', 'Invalid verification code. Please try again.');
      }
    } catch (e: any) {
      console.error(e);
      Alert.alert('Verification Error', e?.message || 'Failed to verify email code.');
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (secondsLeft > 0 || resending) return;
    setResending(true);
    try {
      const res = await sendEmailOTP(email.trim());
      setSecondsLeft(RESEND_SECONDS);
      if (res?.otp) setDevOtp(res.otp);
      Alert.alert('Code Sent', 'A new verification code has been sent to your email.');
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Could not resend code.');
    } finally {
      setResending(false);
    }
  };

  const handleSkip = () => {
    if (isValidEmail) {
      onboarding.setEmail(email.trim());
    }
    router.push('/onboarding/profile');
  };

  return (
    <SafeAreaView style={styles.container}>
      <OnboardingHeader
        progress={3 / 5}
        onBackPress={() => {
          if (step === 'verify') {
            setStep('input');
          } else {
            router.back();
          }
        }}
      />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.keyboardView}
      >
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          {step === 'input' ? (
            <>
              {/* Header Section */}
              <View style={styles.headerTextSection}>
                <Text style={styles.title}>What&apos;s your email?</Text>
                <Text style={styles.description}>
                  Verify your email to secure your account, receive match notifications, and recover access anytime.
                </Text>
              </View>

              {/* Email Input Field */}
              <Pressable
                onPress={() => emailInputRef.current?.focus()}
                style={[styles.inputContainer, isFocused && styles.inputContainerFocused]}
              >
                <Mail size={20} color="#F5537A" style={styles.mailIcon} />
                <TextInput
                  ref={emailInputRef}
                  placeholder="name@example.com"
                  placeholderTextColor="#A0A6B2"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  value={email}
                  onChangeText={setEmail}
                  onFocus={() => setIsFocused(true)}
                  onBlur={() => setIsFocused(false)}
                  style={styles.textInput}
                  autoFocus
                  editable={true}
                />
                {isValidEmail && (
                  <CheckCircle2 size={18} color="#10B981" style={{ marginLeft: 8 }} />
                )}
              </Pressable>

              {/* Security guarantee */}
              <View style={styles.privacyContainer}>
                <Shield size={16} color="#F5537A" style={styles.privacyIcon} />
                <Text style={styles.privacyText}>
                  We will never share or sell your email address.
                </Text>
              </View>

              {/* CTA Button */}
              <Button
                onPress={handleSendCode}
                title="Send Verification Code"
                disabled={!isValidEmail}
                loading={loading}
                rightIcon={<ArrowRight size={20} color="#FFFFFF" />}
                style={[styles.submitBtn, isValidEmail ? styles.activeSubmitBtn : undefined]}
              />

              {/* Skip option */}
              <TouchableOpacity style={styles.skipBtn} onPress={handleSkip} activeOpacity={0.7}>
                <Text style={styles.skipBtnText}>I&apos;ll do this later (Skip)</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              {/* OTP Stage Header */}
              <View style={styles.headerTextSection}>
                <Text style={styles.title}>Check your inbox</Text>
                <Text style={styles.description}>
                  We sent a 6-digit verification code to{' '}
                  <Text style={styles.highlightText}>{email}</Text>.
                </Text>
                <TouchableOpacity onPress={() => setStep('input')} activeOpacity={0.7} style={styles.editBtn}>
                  <Text style={styles.editPhoneText}>Edit email address</Text>
                </TouchableOpacity>
              </View>

              {/* Dev Mode Banner */}
              {!emailDelivered && (
                <View style={styles.devHintBox}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.devHintTitle}>Development Mode</Text>
                    <Text style={styles.devHintText}>
                      Code: <Text style={styles.devHintCode}>{devOtp || '123456'}</Text>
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

              {/* 6 OTP Boxes */}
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
                    <Text style={styles.resendText}>Didn&apos;t receive it? </Text>
                    <TouchableOpacity onPress={handleResend} disabled={resending} activeOpacity={0.7}>
                      <Text style={styles.resendHighlight}>{resending ? 'Sending...' : 'Resend Code'}</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>

              {/* Submit Button */}
              <Button
                onPress={handleVerify}
                title="Verify Email"
                disabled={!isOtpComplete}
                loading={loading}
                rightIcon={<ArrowRight size={20} color="#FFFFFF" />}
                style={[styles.submitBtn, isOtpComplete ? styles.activeSubmitBtn : undefined]}
              />

              {/* Skip option */}
              <TouchableOpacity style={styles.skipBtn} onPress={handleSkip} activeOpacity={0.7}>
                <Text style={styles.skipBtnText}>I&apos;ll verify later (Skip)</Text>
              </TouchableOpacity>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFF8FA',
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
    fontSize: 32,
    fontWeight: '800',
    color: '#151922',
    letterSpacing: -0.6,
    lineHeight: 40,
    marginBottom: 10,
  },
  description: {
    fontSize: 15,
    fontWeight: '400',
    color: '#687080',
    lineHeight: 22,
  },
  highlightText: {
    color: '#F5537A',
    fontWeight: '700',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    backgroundColor: '#FFF7F9',
    borderWidth: 1.5,
    borderColor: '#F8DCE5',
    borderRadius: 22,
    height: 64,
    paddingHorizontal: 16,
    shadowColor: '#F5537A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 10,
    elevation: 2,
    marginBottom: 16,
  },
  inputContainerFocused: {
    borderColor: '#F5537A',
    backgroundColor: '#FFFFFF',
    shadowOpacity: 0.12,
  },
  mailIcon: {
    marginRight: 12,
  },
  textInput: {
    flex: 1,
    fontSize: 17,
    fontWeight: '600',
    color: '#151922',
    height: '100%',
  },
  privacyContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 32,
    paddingHorizontal: 4,
  },
  privacyIcon: {
    marginRight: 8,
  },
  privacyText: {
    fontSize: 13,
    color: '#687080',
    flex: 1,
    lineHeight: 18,
  },
  submitBtn: {
    width: '100%',
    height: 56,
    borderRadius: 28,
    marginBottom: 16,
  },
  activeSubmitBtn: {
    shadowColor: '#F5537A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 6,
  },
  skipBtn: {
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#8A92A0',
  },
  editBtn: {
    marginTop: 8,
  },
  editPhoneText: {
    fontSize: 14,
    color: '#F5537A',
    fontWeight: '600',
  },
  devHintBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF0F5',
    borderWidth: 1,
    borderColor: '#FFD1DC',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 24,
  },
  devHintTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#F5537A',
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
    color: '#151922',
  },
  autoFillBtn: {
    backgroundColor: '#F5537A',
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
  otpGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
    marginBottom: 20,
    gap: 8,
  },
  otpInput: {
    flex: 1,
    height: 56,
    borderRadius: 16,
    borderWidth: 1.5,
    fontSize: 22,
    fontWeight: '700',
    textAlign: 'center',
    color: '#151922',
  },
  otpInputEmpty: {
    backgroundColor: '#FFFFFF',
    borderColor: '#F8DCE5',
  },
  otpInputFilled: {
    backgroundColor: '#FFFFFF',
    borderColor: '#F5537A',
  },
  otpInputFocused: {
    backgroundColor: '#FFF7F9',
    borderColor: '#F5537A',
    borderWidth: 2,
    shadowColor: '#F5537A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 3,
  },
  resendSection: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
    marginBottom: 32,
    width: '100%',
  },
  resendRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  resendText: {
    fontSize: 14,
    color: '#687080',
    fontWeight: '500',
  },
  resendHighlight: {
    fontSize: 14,
    fontWeight: '700',
    color: '#F5537A',
  },
});
