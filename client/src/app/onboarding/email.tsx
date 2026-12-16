import React, { useState, useRef, useEffect } from 'react';
import { View, StyleSheet, KeyboardAvoidingView, Platform, ScrollView, Pressable, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text, TextInput } from '../../components/ui/AppText';
import { useRouter } from 'expo-router';
import { Mail, Shield, ArrowRight, CheckCircle2 } from 'lucide-react-native';
import Button from '../../components/ui/Button';
import OnboardingHeader from '../../components/onboarding/OnboardingHeader';
import { sendEmailOTP, verifyEmailOTP, AuthApiError } from '../../services/auth';
import { setOnboardingCompleted } from '../../utils/storage';
import { registerPushToken } from '../../services/notifications';
import { onboardingRoute } from '../../utils/onboarding-route';
import { useOnboarding } from '../../context/OnboardingContext';
import { safeBack } from '../../utils/navigation';

const RESEND_SECONDS = 60;

export default function EmailOnboardingScreen() {
  const router = useRouter();
  const onboarding = useOnboarding();

  const [step, setStep] = useState<'input' | 'verify'>('input');
  const [email, setEmail] = useState(onboarding.email || '');
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<{ message: string; error: boolean } | null>(null);
  const [resending, setResending] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(RESEND_SECONDS);
  const [isFocused, setIsFocused] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState<number | null>(0);

  const emailInputRef = useRef<TextInput>(null);
  const sendInFlightRef = useRef(false);

  const formatSendError = (e: any): { title: string; message: string } => {
    const status = e instanceof AuthApiError ? e.status : e?.status;
    if (status === 400) {
      return { title: 'Invalid Email', message: e?.message || 'Please enter a valid email address.' };
    }
    if (status === 429) {
      const wait = typeof e?.retryAfterSeconds === 'number' ? e.retryAfterSeconds : undefined;
      if (wait && wait > 0) setSecondsLeft(wait);
      return {
        title: 'Please Wait',
        message: e?.message || `Too many requests. Try again in ${wait || 60} seconds.`,
      };
    }
    if (status === 502 || status === 503) {
      return {
        title: 'Email Service Unavailable',
        message: e?.message || 'Could not deliver the verification email right now. Please try again shortly.',
      };
    }
    if (status && status >= 500) {
      return { title: 'Server Error', message: 'Something went wrong on our server. Please try again.' };
    }
    if (e?.isNetworkError) {
      return { title: 'Connection Error', message: e?.message || 'Check your network connection and try again.' };
    }
    return { title: 'Could not send code', message: e?.message || 'Please try again.' };
  };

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
    if (!isValidEmail || loading || sendInFlightRef.current) return;
    sendInFlightRef.current = true;
    setLoading(true);
    setNotice(null);
    try {
      const res = await sendEmailOTP(email.trim());
      onboarding.setEmail(email.trim());
      setOtp(['', '', '', '', '', '']);
      const nextWait =
        typeof res?.retryAfter === 'number'
          ? res.retryAfter
          : typeof res?.cooldownSeconds === 'number'
            ? res.cooldownSeconds
            : RESEND_SECONDS;
      setSecondsLeft(nextWait);
      setStep('verify');
    } catch (e: any) {
      const errInfo = formatSendError(e);
      setNotice({ message: errInfo.message, error: true });
    } finally {
      sendInFlightRef.current = false;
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
    if (!isOtpComplete || loading) return;
    setLoading(true);
    setNotice(null);
    try {
      const res = await verifyEmailOTP(email.trim(), enteredOtp, acceptedTerms);
      if (res && res.token) {
        onboarding.setEmail(email.trim());
        await setOnboardingCompleted(res.onboarding?.completed === true);
        void registerPushToken();
        router.replace(onboardingRoute(res.onboarding));
      } else {
        setNotice({ message: 'Invalid verification code. Please try again.', error: true });
      }
    } catch (e: any) {
      setNotice({ message: e?.message || 'Failed to verify email code. Try again.', error: true });
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (secondsLeft > 0 || resending || sendInFlightRef.current) return;
    sendInFlightRef.current = true;
    setResending(true);
    setNotice(null);
    try {
      const res = await sendEmailOTP(email.trim());
      const nextWait =
        typeof res?.retryAfter === 'number'
          ? res.retryAfter
          : typeof res?.cooldownSeconds === 'number'
            ? res.cooldownSeconds
            : RESEND_SECONDS;
      setSecondsLeft(nextWait);
      setNotice({ message: 'A new verification code has been sent to your email.', error: false });
    } catch (e: any) {
      const errInfo = formatSendError(e);
      setNotice({ message: errInfo.message, error: true });
    } finally {
      sendInFlightRef.current = false;
      setResending(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <OnboardingHeader
        progress={3 / 5}
        onBackPress={() => {
          if (step === 'verify') {
            setStep('input');
            setNotice(null);
          } else {
            safeBack(router, '/intro');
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
                <Mail size={20} color="#E8407F" style={styles.mailIcon} />
                <TextInput
                  ref={emailInputRef}
                  placeholder="name@example.com"
                  placeholderTextColor="#C9A9B8"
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
                <Shield size={16} color="#E8407F" style={styles.privacyIcon} />
                <Text style={styles.privacyText}>
                  We will never share or sell your email address.
                </Text>
              </View>

              <TouchableOpacity
                onPress={() => setAcceptedTerms((value) => !value)}
                activeOpacity={0.8}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: acceptedTerms }}
                style={styles.consentRow}
              >
                <View style={[styles.checkbox, acceptedTerms && styles.checkboxOn]}>
                  {acceptedTerms ? <CheckCircle2 size={16} color="#FFFFFF" strokeWidth={3} /> : null}
                </View>
                <Text style={styles.consentText}>
                  I am 18 or older and I agree to the{' '}
                  <Text style={styles.consentLink} onPress={() => router.push('/legal/terms')}>Terms of Service</Text>
                  {' '}and the{' '}
                  <Text style={styles.consentLink} onPress={() => router.push('/legal/privacy')}>Privacy Policy</Text>.
                </Text>
              </TouchableOpacity>

              {notice ? <Text accessibilityRole={notice.error ? 'alert' : undefined} accessibilityLiveRegion="polite"
                style={{ marginVertical: 10, color: notice.error ? '#9D174D' : '#166534' }}>{notice.message}</Text> : null}
              {/* CTA Button */}
              <Button
                onPress={handleSendCode}
                title="Continue"
                disabled={!isValidEmail || !acceptedTerms}
                loading={loading}
                rightIcon={<ArrowRight size={20} color="#FFFFFF" />}
                style={[styles.submitBtn, isValidEmail && acceptedTerms ? styles.activeSubmitBtn : undefined]}
              />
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
                <TouchableOpacity onPress={() => { setStep('input'); setNotice(null); }} activeOpacity={0.7} style={styles.editBtn}>
                  <Text style={styles.editPhoneText}>Edit email address</Text>
                </TouchableOpacity>
              </View>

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

              {notice ? <Text accessibilityRole={notice.error ? 'alert' : undefined} accessibilityLiveRegion="polite"
                style={{ marginVertical: 10, color: notice.error ? '#9D174D' : '#166534' }}>{notice.message}</Text> : null}
              {/* Submit Button */}
              <Button
                onPress={handleVerify}
                title="Verify Email"
                disabled={!isOtpComplete}
                loading={loading}
                rightIcon={<ArrowRight size={20} color="#FFFFFF" />}
                style={[styles.submitBtn, isOtpComplete ? styles.activeSubmitBtn : undefined]}
              />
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
    fontSize: 32,
    fontWeight: '800',
    color: '#2A1020',
    letterSpacing: -0.6,
    lineHeight: 40,
    marginBottom: 10,
  },
  description: {
    fontSize: 15,
    fontWeight: '400',
    color: '#7A6270',
    lineHeight: 22,
  },
  highlightText: {
    color: '#E8407F',
    fontWeight: '700',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#F7C6D8',
    borderRadius: 22,
    height: 64,
    paddingHorizontal: 16,
    shadowColor: '#E8407F',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 10,
    elevation: 2,
    marginBottom: 16,
  },
  inputContainerFocused: {
    borderColor: '#E8407F',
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
    color: '#2A1020',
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
    color: '#7A6270',
    flex: 1,
    lineHeight: 18,
  },
  consentRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 20,
    paddingHorizontal: 2,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: '#E8407F',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
    marginTop: 1,
    backgroundColor: '#FFFFFF',
  },
  checkboxOn: {
    backgroundColor: '#E8407F',
  },
  consentText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
    color: '#7A6270',
  },
  consentLink: {
    color: '#E8407F',
    fontWeight: '700',
  },
  submitBtn: {
    width: '100%',
    height: 56,
    borderRadius: 28,
    marginBottom: 16,
  },
  activeSubmitBtn: {
    shadowColor: '#E8407F',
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
    color: '#B79AA8',
  },
  editBtn: {
    marginTop: 8,
  },
  editPhoneText: {
    fontSize: 14,
    color: '#E8407F',
    fontWeight: '600',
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
    marginBottom: 24,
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
    color: '#7A6270',
    fontWeight: '500',
  },
  resendHighlight: {
    fontSize: 14,
    fontWeight: '700',
    color: '#E8407F',
  },
});
