import React, { useState, useEffect } from 'react';
import { View, StyleSheet, ScrollView, TouchableOpacity, Platform, StatusBar, Alert, Modal } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text, TextInput } from '../components/ui/AppText';
import { Colors } from '../constants/theme';
import { D, R, T, card, cardShadow } from '../constants/design';
import ToggleSwitch from '../components/ui/ToggleSwitch';
import { useRouter } from 'expo-router';
import { logoutUser } from '../services/auth';
import { fetchBlockedUsers, unblockUser, type BlockedUser } from '../services/chat';
import { getDiscoveryPreferences, clearDiscoveryLocation, type DiscoveryPreferences } from '../services/discoveryPreferences';
import { getUserCache, saveUserCache } from '../utils/storage';
import { deleteAccount, deletionRequestUrl } from '../services/account';
import { fetchNotificationPrefs, saveNotificationPrefs, type NotificationPrefs } from '../services/notifications';
import { safeBack, useSafeHardwareBack } from '../utils/navigation';
import {
  ArrowLeft,
  ChevronRight,
  User,
  Mail,
  MapPin,
  Target,
  Heart,
  Zap,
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
  Trash2,
} from 'lucide-react-native';

export default function SettingsScreen() {
  const router = useRouter();
  useSafeHardwareBack(router, '/profile');

  // Notification switches live on the server, so they survive a reinstall and
  // the backend can honour them before it pushes anything.
  const [notifications, setNotifications] = useState<NotificationPrefs>({ newMatches: true, newMessages: true, talkNow: true });
  const [notifBusy, setNotifBusy] = useState(false);
  const [notifError, setNotifError] = useState('');
  const loadNotifications = async () => {
    try { setNotifications(await fetchNotificationPrefs()); }
    catch (error) { setNotifError(error instanceof Error ? error.message : 'Could not load notification settings.'); }
  };
  const toggleNotification = async (key: keyof NotificationPrefs) => {
    if (notifBusy) return;
    const previous = notifications;
    const next = { ...notifications, [key]: !notifications[key] };
    setNotifBusy(true);
    setNotifError('');
    setNotifications(next);
    try { setNotifications(await saveNotificationPrefs({ [key]: next[key] })); }
    catch (error) {
      setNotifications(previous);
      setNotifError(error instanceof Error ? error.message : 'Could not save that setting.');
    } finally { setNotifBusy(false); }
  };

  // Account deletion
  const [deleteVisible, setDeleteVisible] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const closeDelete = () => { if (deleteBusy) return; setDeleteVisible(false); setDeleteConfirmText(''); setDeleteError(''); };
  const handleDeleteAccount = async () => {
    if (deleteBusy || deleteConfirmText.trim().toUpperCase() !== 'DELETE') return;
    setDeleteBusy(true);
    setDeleteError('');
    try {
      await deleteAccount();
      await logoutUser();
      setDeleteVisible(false);
      router.replace('/intro');
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : 'Your account could not be deleted. Try again.');
    } finally { setDeleteBusy(false); }
  };

  // App Preferences Toggle State
  const [soundHaptics, setSoundHaptics] = useState(true);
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

  useEffect(() => {
    let active = true;
    void getDiscoveryPreferences().then(value => { if (active) setDiscovery(value); })
      .catch(error => { if (active) setPreferenceError(error instanceof Error ? error.message : 'Could not load settings.'); });
    void loadNotifications();
    return () => { active = false; };
  }, []);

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
      <Modal visible={deleteVisible} animationType="slide" onRequestClose={closeDelete}>
        <SafeAreaView style={{ flex: 1, backgroundColor: '#FFF9FA', padding: 20 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
            <TouchableOpacity onPress={closeDelete} disabled={deleteBusy} style={styles.backBtn} activeOpacity={0.7}>
              <ArrowLeft size={22} color="#2A1020" strokeWidth={2.2} />
            </TouchableOpacity>
            <Text accessibilityRole="header" style={{ fontSize: 20, fontWeight: '800', marginLeft: 10, color: Colors.text }}>
              Delete account
            </Text>
          </View>
          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            <Text style={styles.deleteLead}>This removes your VibeMatch account and everything attached to it:</Text>
            <Text style={styles.deleteBullet}>• your profile, photos, interests and saved location</Text>
            <Text style={styles.deleteBullet}>• your matches, messages and meetup invitations</Text>
            <Text style={styles.deleteBullet}>• your notification tokens and the reports you filed</Text>
            <Text style={styles.deleteLead}>This cannot be undone, and the same email can sign up again later as a new account.</Text>
            <Text style={styles.deleteLabel}>Type DELETE to confirm</Text>
            <TextInput
              value={deleteConfirmText}
              onChangeText={setDeleteConfirmText}
              placeholder="DELETE"
              placeholderTextColor="#C9A9B8"
              autoCapitalize="characters"
              autoCorrect={false}
              editable={!deleteBusy}
              style={styles.deleteInput}
            />
            {deleteError ? <Text accessibilityRole="alert" style={{ color: '#9D174D', marginTop: 10 }}>{deleteError}</Text> : null}
            <TouchableOpacity
              onPress={handleDeleteAccount}
              disabled={deleteBusy || deleteConfirmText.trim().toUpperCase() !== 'DELETE'}
              activeOpacity={0.85}
              style={[styles.deleteBtn, (deleteBusy || deleteConfirmText.trim().toUpperCase() !== 'DELETE') && styles.deleteBtnDisabled]}
            >
              <Text style={styles.deleteBtnText}>{deleteBusy ? 'Deleting...' : 'Delete my account permanently'}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={closeDelete} disabled={deleteBusy} style={{ alignItems: 'center', paddingVertical: 16 }}>
              <Text style={{ color: Colors.textSecondary, fontWeight: '600' }}>Keep my account</Text>
            </TouchableOpacity>
            <Text style={{ fontSize: 12, color: Colors.textMuted, textAlign: 'center', marginTop: 4 }}>
              Locked out? Delete from the web page: {deletionRequestUrl()}
            </Text>
            <View style={{ height: 24 }} />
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
        <Text style={styles.sectionTitle}>Account</Text>
        <View style={styles.sectionCard}>

          <SettingRow
            icon={<User size={18} color="#E8407F" strokeWidth={2.2} />}
            title="Edit Profile"
            subtitle="Update your photos, bio & personal details"
            onPress={() => router.push('/onboarding/profile')}
          />
          <SettingRow
            icon={<Mail size={18} color="#E8407F" strokeWidth={2.2} />}
            title="Email"
            subtitle="The address you sign in with"
            onPress={() => router.push('/onboarding/email')}
          />
          <SettingRow
            icon={<Trash2 size={18} color="#B91C1C" strokeWidth={2.2} />}
            title="Delete account"
            subtitle="Permanently remove your profile, photos and chats"
            onPress={() => { setDeleteError(''); setDeleteVisible(true); }}
            isLast
          />
        </View>

        {/* 2. Discovery & Matching Section */}
        <Text style={styles.sectionTitle}>Discovery & Matching</Text>
        <View style={styles.sectionCard}>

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
        <Text style={styles.sectionTitle}>Privacy & Safety</Text>
        <View style={styles.sectionCard}>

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
        <Text style={styles.sectionTitle}>Notifications</Text>
        <View style={styles.sectionCard}>

          <ToggleSettingRow
            icon={<Sparkles size={18} color="#E8407F" strokeWidth={2.2} />}
            title="New Matches"
            subtitle="When someone starts a chat with you"
            value={notifications.newMatches}
            onValueChange={() => { void toggleNotification('newMatches'); }}
          />
          <ToggleSettingRow
            icon={<MessageCircle size={18} color="#E8407F" strokeWidth={2.2} />}
            title="New Messages"
            subtitle="When someone replies in a chat"
            value={notifications.newMessages}
            onValueChange={() => { void toggleNotification('newMessages'); }}
          />
          <ToggleSettingRow
            icon={<Zap size={18} color="#E8407F" strokeWidth={2.2} />}
            title="Talk Now Requests"
            subtitle="When someone is free to talk right now"
            value={notifications.talkNow}
            onValueChange={() => { void toggleNotification('talkNow'); }}
            isLast
          />
          {notifError ? <Text accessibilityRole="alert" style={{ paddingHorizontal: 15, paddingBottom: 12, color: Colors.text }}>{notifError}</Text> : null}
        </View>

        {/* 5. App Preferences Section */}
        <Text style={styles.sectionTitle}>App Preferences</Text>
        <View style={styles.sectionCard}>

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
        <Text style={styles.sectionTitle}>Support</Text>
        <View style={styles.sectionCard}>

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
            title="Terms of Service"
            subtitle="The rules for using VibeMatch"
            onPress={() => router.push('/legal/terms')}
          />
          <SettingRow
            icon={<Shield size={18} color="#E8407F" strokeWidth={2.2} />}
            title="Privacy Policy"
            subtitle="What we collect, who sees it, how to delete it"
            onPress={() => router.push('/legal/privacy')}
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
      <ToggleSwitch value={value} onValueChange={onValueChange} accessibilityLabel={title} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: D.bg },
  header: {
    height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, backgroundColor: D.surface,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: D.line,
  },
  backBtn: {
    width: 40, height: 40, borderRadius: R.pill, alignItems: 'center', justifyContent: 'center',
    backgroundColor: D.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: D.line, ...cardShadow,
  },
  headerTitle: { ...T.screenTitle, flex: 1, textAlign: 'center' },
  scrollContent: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 40 },
  sectionTitle: { ...T.eyebrow, marginTop: 16, marginBottom: 8, marginLeft: 4 },
  sectionCard: {
    ...card, paddingHorizontal: 14, paddingVertical: 2, marginBottom: 4,
  },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingVertical: 9 },
  rowBorder: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: D.line, marginLeft: 46 },
  iconCircle: {
    width: 34, height: 34, borderRadius: R.sm, backgroundColor: D.pink50,
    alignItems: 'center', justifyContent: 'center', marginRight: 12,
  },
  rowTextWrap: { flex: 1, paddingRight: 10 },
  rowTitle: { ...T.rowTitle, marginBottom: 2 },
  rowSubtitle: { ...T.small, color: D.muted },
  logoutBtn: {
    height: 54, borderRadius: R.pill, backgroundColor: D.surface, borderWidth: 1.5, borderColor: D.pink100,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 20, marginBottom: 20,
  },
  logoutText: { fontSize: 15, fontWeight: '700', color: D.pink600, letterSpacing: 0.2 },
  footerText: { textAlign: 'center', fontSize: 12.5, fontWeight: '600', color: D.muted2, marginBottom: 4 },
  versionText: { textAlign: 'center', fontSize: 11, fontWeight: '500', color: D.muted2 },
  deleteLead: { ...T.body, marginBottom: 10 },
  deleteBullet: { ...T.body, lineHeight: 22 },
  deleteLabel: { ...T.eyebrow, marginTop: 18, marginBottom: 8 },
  deleteInput: {
    borderWidth: 1.5, borderColor: D.pink100, borderRadius: R.md, paddingHorizontal: 14, paddingVertical: 12,
    fontSize: 16, color: D.ink, backgroundColor: D.surface,
  },
  deleteBtn: { marginTop: 18, backgroundColor: '#B91C1C', borderRadius: R.pill, paddingVertical: 15, alignItems: 'center' },
  deleteBtnDisabled: { opacity: 0.45 },
  deleteBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
});
