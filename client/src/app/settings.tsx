import React, { useState, useEffect } from 'react';
import { View, StyleSheet, ScrollView, TouchableOpacity, Switch, Platform, StatusBar, Alert, Modal } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '../components/ui/AppText';
import { useRouter } from 'expo-router';
import { getTwoFactorStatus, enableTwoFactor, disableTwoFactor, logoutUser } from '../services/auth';
import { fetchBlockedUsers, unblockUser, type BlockedUser } from '../services/chat';
import { getDiscoveryPreferences, clearDiscoveryLocation, type DiscoveryPreferences } from '../services/discoveryPreferences';
import { getUserCache, saveUserCache } from '../utils/storage';
import { safeBack, useSafeHardwareBack } from '../utils/navigation';
import {
  ArrowLeft,
  ChevronRight,
  User,
  Smartphone,
  Mail,
  MapPin,
  Target,
  Heart,
  Zap,
  Lock,
  Shield,
  UserX,
  Eye,
  Sparkles,
  MessageCircle,
  Bell,
  Moon,
  Globe,
  Volume2,
  Wifi,
  HelpCircle,
  MessageSquare,
  AlertTriangle,
  FileText,
} from 'lucide-react-native';

export default function SettingsScreen() {
  const router = useRouter();
  useSafeHardwareBack(router, '/profile');

  // Notification Toggles State
  const [newMatchesNotif, setNewMatchesNotif] = useState(true);
  const [newMessagesNotif, setNewMessagesNotif] = useState(true);
  const [talkNowNotif, setTalkNowNotif] = useState(true);
  const [appUpdatesNotif, setAppUpdatesNotif] = useState(false);

  // App Preferences Toggle State
  const [soundHaptics, setSoundHaptics] = useState(true);
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(false);
  const [discovery, setDiscovery] = useState<DiscoveryPreferences | null>(null);
  const [preferenceBusy, setPreferenceBusy] = useState(false);
  const [preferenceError, setPreferenceError] = useState('');
  const loadPreferences = async (updates?: Partial<DiscoveryPreferences>) => {
    setPreferenceBusy(true);
    setPreferenceError('');
    try { setDiscovery(await getDiscoveryPreferences(updates)); }
    catch (error) { setPreferenceError(error instanceof Error ? error.message : 'Could not save settings. Try again.'); }
    finally { setPreferenceBusy(false); }
  };

  useEffect(() => { void loadPreferences(); }, []);

  const clearLocation = async () => {
    if (preferenceBusy) return;
    setPreferenceError('');
    setPreferenceBusy(true);
    try {
      await clearDiscoveryLocation();
      const cached = await getUserCache();
      if (cached) await saveUserCache({ ...cached, location: null, locationCoordinates: null });
      setPreferenceError('Location cleared. Set a new one before using nearby discovery.');
    } catch (error) {
      setPreferenceError(error instanceof Error ? error.message : 'Could not clear location.');
    } finally { setPreferenceBusy(false); }
  };
  const [dataSaver, setDataSaver] = useState(false);

  const cycleDistance = () => {
    if (preferenceBusy) return;
    if (!discovery) { void loadPreferences(); return; }
    const options = [5, 10, 25, 50];
    const next = options[(options.indexOf(discovery.discoveryRadiusKm) + 1) % options.length];
    void loadPreferences({ discoveryRadiusKm: next });
  };

  useEffect(() => {
    getTwoFactorStatus().then((res) => {
      if (res.success) setTwoFactorEnabled(Boolean(res.twoFactorEnabled));
    });
  }, []);

  const handleToggle2FA = async (enable: boolean) => {
    try {
      if (enable) {
        const res = await enableTwoFactor();
        if (res.success) {
          setTwoFactorEnabled(true);
          Alert.alert('Security', 'Two-step verification has been enabled.');
        } else {
          Alert.alert('Error', res.message || 'Could not enable two-step verification.');
        }
      } else {
        const res = await disableTwoFactor();
        if (res.success) {
          setTwoFactorEnabled(false);
          Alert.alert('Security', 'Two-step verification has been disabled.');
        }
      }
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Failed to update two-step verification setting.');
    }
  };

  const handleLogout = () => {
    const doLogout = async () => {
      await logoutUser();
      router.replace('/onboarding/email');
    };

    if (Platform.OS === 'web') {
      if (window.confirm('Are you sure you want to log out of VibeMatch?')) {
        doLogout();
      }
    } else {
      Alert.alert('Log Out', 'Are you sure you want to log out of VibeMatch?', [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Log Out',
          style: 'destructive',
          onPress: doLogout,
        },
      ]);
    }
  };

  const [blockedVisible, setBlockedVisible] = useState(false);
  const [blockedUsers, setBlockedUsers] = useState<BlockedUser[]>([]);
  const [blockedBusy, setBlockedBusy] = useState(false);
  const [blockedError, setBlockedError] = useState('');
  const loadBlocked = async () => {
    setBlockedVisible(true);
    setBlockedBusy(true);
    setBlockedError('');
    try { setBlockedUsers(await fetchBlockedUsers()); }
    catch (error) { setBlockedError(error instanceof Error ? error.message : 'Could not load blocked users.'); }
    finally { setBlockedBusy(false); }
  };
  const handleUnblock = async (id: string) => {
    setBlockedBusy(true);
    setBlockedError('');
    try {
      await unblockUser(id);
      setBlockedUsers((users) => users.filter((user) => user.id !== id));
    } catch (error) { setBlockedError(error instanceof Error ? error.message : 'Could not unblock this user.'); }
    finally { setBlockedBusy(false); }
  };

  return (
    <SafeAreaView style={styles.container}>
      <Modal visible={blockedVisible} animationType="slide" onRequestClose={() => setBlockedVisible(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: '#FFF9FA', padding: 20 }}>
          <SettingRow icon={<ArrowLeft color="#E8407F" size={18} />} title="Back" onPress={() => setBlockedVisible(false)} />
          <Text accessibilityRole="header">Blocked users</Text>
          {blockedError ? <Text accessibilityRole="alert">{blockedError}</Text> : null}
          {blockedError && !blockedBusy ? <SettingRow icon={<UserX color="#E8407F" size={18} />} title="Retry" onPress={loadBlocked} /> : null}
          {blockedBusy ? <Text>Working…</Text> : null}
          {!blockedBusy && !blockedError && !blockedUsers.length ? <Text>No blocked users.</Text> : null}
          <ScrollView>
            {blockedUsers.map((user) => (
              <SettingRow key={user.id} icon={<UserX color="#E8407F" size={18} />} title={user.name}
                subtitle="Tap to unblock" onPress={() => { if (!blockedBusy) void handleUnblock(user.id); }} />
            ))}
          </ScrollView>
        </SafeAreaView>
      </Modal>
      <StatusBar barStyle="dark-content" backgroundColor="#FFF1F5" />

      {/* Clean Top Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => safeBack(router, '/profile')}
          style={styles.backBtn}
          activeOpacity={0.7}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <ArrowLeft size={22} color="#2A1020" strokeWidth={2.2} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Settings</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* 1. Account Section */}
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Account</Text>

          <SettingRow
            icon={<User size={18} color="#E8407F" strokeWidth={2.2} />}
            title="Edit Profile"
            subtitle="Update your photos, bio & personal details"
            onPress={() => router.push('/onboarding/profile')}
          />
          <SettingRow
            icon={<Smartphone size={18} color="#E8407F" strokeWidth={2.2} />}
            title="Phone Number"
            subtitle="Manage your verified phone number"
            onPress={() => router.push('/onboarding/phone')}
          />
          <SettingRow
            icon={<Mail size={18} color="#E8407F" strokeWidth={2.2} />}
            title="Email"
            subtitle="Manage your email address"
            onPress={() => router.push('/onboarding/email')}
            isLast
          />
        </View>

        {/* 2. Discovery & Matching Section */}
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Discovery & Matching</Text>

          <SettingRow
            icon={<MapPin size={18} color="#E8407F" strokeWidth={2.2} />}
            title="Discovery Distance"
            subtitle={discovery ? `People within ${discovery.discoveryRadiusKm} km (tap to change)` : 'Tap to load preferences'}
            onPress={cycleDistance}
          />
          <SettingRow
            icon={<MapPin size={18} color="#E8407F" strokeWidth={2.2} />}
            title="Clear Saved Location"
            subtitle="Remove the location used for nearby matching"
            onPress={clearLocation}
          />
          {preferenceError ? <Text style={{ paddingHorizontal: 15, color: Colors.text }}>{preferenceError}</Text> : null}
          <SettingRow
            icon={<Target size={18} color="#E8407F" strokeWidth={2.2} />}
            title="Matching Preferences"
            subtitle="Age, interests & compatibility"
            onPress={() => router.push('/onboarding/interests')}
          />
          <SettingRow
            icon={<Heart size={18} color="#E8407F" strokeWidth={2.2} />}
            title="Dating Preferences"
            subtitle="Control who you want to meet"
            onPress={() => router.push('/onboarding/intent')}
          />
          <SettingRow
            icon={<Zap size={18} color="#E8407F" strokeWidth={2.2} />}
            title="Talk Now Preferences"
            subtitle="Manage your real-time availability"
            onPress={() => router.push('/talk-now')}
            isLast
          />
        </View>

        {/* 3. Privacy & Safety Section */}
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Privacy & Safety</Text>

          <ToggleSettingRow
            icon={<Lock size={18} color="#E8407F" strokeWidth={2.2} />}
            title="Two-Step Verification"
            subtitle={twoFactorEnabled ? 'Active (protected by phone OTP)' : 'Protect your account with phone OTP'}
            value={twoFactorEnabled}
            onValueChange={handleToggle2FA}
          />
          <SettingRow
            icon={<Shield size={18} color="#E8407F" strokeWidth={2.2} />}
            title="Safety Center"
            subtitle="Safety tools and community guidelines"
            onPress={() =>
              Alert.alert(
                'Safety Center',
                'VibeMatch is an 18+ verified community. Always meet in public places, never share financial details, and use Block or Report anytime in chat.'
              )
            }
          />
          <SettingRow
            icon={<UserX size={18} color="#E8407F" strokeWidth={2.2} />}
            title="Blocked Users"
            subtitle="Manage people you've blocked"
            onPress={loadBlocked}
          />
          <SettingRow
            icon={<Eye size={18} color="#E8407F" strokeWidth={2.2} />}
            title="Profile Visibility"
            subtitle={discovery ? discovery.profileVisible ? 'Visible in Discovery' : 'Hidden from Discovery' : 'Tap to load preferences'}
            onPress={() => {
              if (!preferenceBusy) void loadPreferences(discovery ? { profileVisible: !discovery.profileVisible } : undefined);
            }}
            isLast
          />
        </View>

        {/* 4. Notifications Section */}
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Notifications</Text>

          <ToggleSettingRow
            icon={<Sparkles size={18} color="#E8407F" strokeWidth={2.2} />}
            title="New Matches"
            subtitle="Get notified when someone matches with you"
            value={newMatchesNotif}
            onValueChange={setNewMatchesNotif}
          />
          <ToggleSettingRow
            icon={<MessageCircle size={18} color="#E8407F" strokeWidth={2.2} />}
            title="New Messages"
            subtitle="Get notified when someone sends a message"
            value={newMessagesNotif}
            onValueChange={setNewMessagesNotif}
          />
          <ToggleSettingRow
            icon={<Zap size={18} color="#E8407F" strokeWidth={2.2} />}
            title="Talk Now Requests"
            subtitle="Receive notifications for Talk Now"
            value={talkNowNotif}
            onValueChange={setTalkNowNotif}
          />
          <ToggleSettingRow
            icon={<Bell size={18} color="#E8407F" strokeWidth={2.2} />}
            title="App Notifications"
            subtitle="General VibeMatch updates"
            value={appUpdatesNotif}
            onValueChange={setAppUpdatesNotif}
            isLast
          />
        </View>

        {/* 5. App Preferences Section */}
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>App Preferences</Text>

          <SettingRow
            icon={<Moon size={18} color="#E8407F" strokeWidth={2.2} />}
            title="Appearance"
            subtitle="Light Mode (VibeMatch Signature)"
            onPress={() => Alert.alert('Appearance', 'VibeMatch Signature Light theme is active.')}
          />
          <SettingRow
            icon={<Globe size={18} color="#E8407F" strokeWidth={2.2} />}
            title="Language"
            subtitle="English"
            onPress={() => Alert.alert('Language', 'App language is set to English.')}
          />
          <ToggleSettingRow
            icon={<Volume2 size={18} color="#E8407F" strokeWidth={2.2} />}
            title="Sound & Haptics"
            subtitle="Sounds and vibration feedback"
            value={soundHaptics}
            onValueChange={setSoundHaptics}
          />
          <SettingRow
            icon={<Wifi size={18} color="#E8407F" strokeWidth={2.2} />}
            title="Data Usage"
            subtitle={dataSaver ? 'Data Saver active' : 'Standard quality'}
            onPress={() => setDataSaver((v) => !v)}
            isLast
          />
        </View>

        {/* 6. Support Section */}
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Support</Text>

          <SettingRow
            icon={<HelpCircle size={18} color="#E8407F" strokeWidth={2.2} />}
            title="Help Center"
            onPress={() =>
              Alert.alert(
                'Help Center',
                'Use Talk Now to connect instantly with nearby people, or browse Explore to discover profiles matching your interests.'
              )
            }
          />
          <SettingRow
            icon={<MessageSquare size={18} color="#E8407F" strokeWidth={2.2} />}
            title="Contact Support"
            onPress={() => Alert.alert('Contact Support', 'Reach our support team anytime at thegkc77@gmail.com')}
          />
          <SettingRow
            icon={<AlertTriangle size={18} color="#E8407F" strokeWidth={2.2} />}
            title="Report a Problem"
            onPress={() =>
              Alert.alert(
                'Report a Problem',
                'Please email bug details to thegkc77@gmail.com and we will investigate immediately.'
              )
            }
          />
          <SettingRow
            icon={<FileText size={18} color="#E8407F" strokeWidth={2.2} />}
            title="Terms & Privacy"
            onPress={() =>
              Alert.alert(
                'Terms & Privacy',
                'Your data is secured by Firebase Authentication & Cloud Security Rules. Precise GPS coordinates are never shared publicly.'
              )
            }
            isLast
          />
        </View>

        {/* 7. Log Out Button */}
        <TouchableOpacity
          onPress={handleLogout}
          style={styles.logoutBtn}
          activeOpacity={0.8}
        >
          <Text style={styles.logoutText}>Log Out</Text>
        </TouchableOpacity>

        {/* App Footer */}
        <Text style={styles.footerText}>
          VibeMatch • Dating × Social Discovery
        </Text>
        <Text style={styles.versionText}>Version 1.0.0 (Build 42)</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

// Reusable Setting Row Component (Navigational with Chevron)
interface SettingRowProps {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  onPress?: () => void;
  isLast?: boolean;
}

function SettingRow({ icon, title, subtitle, onPress, isLast }: SettingRowProps) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={onPress ? 0.7 : 0.9}
      style={[styles.row, !isLast && styles.rowBorder]}
    >
      <View style={styles.iconCircle}>{icon}</View>
      <View style={styles.rowTextWrap}>
        <Text style={styles.rowTitle}>{title}</Text>
        {subtitle ? <Text style={styles.rowSubtitle}>{subtitle}</Text> : null}
      </View>
      <ChevronRight size={18} color="#B79AA8" strokeWidth={2} />
    </TouchableOpacity>
  );
}

// Reusable Toggle Setting Row Component (Switch)
interface ToggleSettingRowProps {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  value: boolean;
  onValueChange: (val: boolean) => void;
  isLast?: boolean;
}

function ToggleSettingRow({
  icon,
  title,
  subtitle,
  value,
  onValueChange,
  isLast,
}: ToggleSettingRowProps) {
  return (
    <View style={[styles.row, !isLast && styles.rowBorder]}>
      <View style={styles.iconCircle}>{icon}</View>
      <View style={styles.rowTextWrap}>
        <Text style={styles.rowTitle}>{title}</Text>
        {subtitle ? <Text style={styles.rowSubtitle}>{subtitle}</Text> : null}
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: '#E5E7EB', true: '#FFF1F5' }}
        thumbColor={value ? '#E8407F' : '#B79AA8'}
        ios_backgroundColor="#E5E7EB"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFF1F5',
  },
  header: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    backgroundColor: '#FFF1F5',
    borderBottomWidth: 1,
    borderBottomColor: '#F7C6D8',
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#F7C6D8',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#2A1020',
    letterSpacing: -0.4,
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 40,
  },
  sectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 6,
    marginBottom: 22,
    borderWidth: 1,
    borderColor: '#F7C6D8',
    shadowColor: '#E8407F',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#2A1020',
    marginBottom: 12,
    letterSpacing: -0.3,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
  },
  rowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: '#F8ECF0',
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FFF1F5',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  rowTextWrap: {
    flex: 1,
    paddingRight: 10,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#2A1020',
    marginBottom: 2,
  },
  rowSubtitle: {
    fontSize: 13,
    fontWeight: '400',
    color: '#7A6270',
    lineHeight: 18,
  },
  logoutBtn: {
    height: 56,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#E8407F',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    marginBottom: 20,
    shadowColor: '#E8407F',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 2,
  },
  logoutText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#E8407F',
    letterSpacing: 0.3,
  },
  footerText: {
    textAlign: 'center',
    fontSize: 13,
    fontWeight: '700',
    color: '#B79AA8',
    marginBottom: 4,
  },
  versionText: {
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '500',
    color: '#D1D5DB',
  },
});
