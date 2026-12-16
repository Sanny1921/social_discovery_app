import React, { useState, useEffect } from 'react';
import { View, StyleSheet, ScrollView, TouchableOpacity, Platform, Modal, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text, TextInput } from '../components/ui/AppText';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors } from '../constants/theme';
import { D, R, T, card, cardShadow } from '../constants/design';
import ToggleSwitch from '../components/ui/ToggleSwitch';
import BottomNavBar from '../components/ui/BottomNavBar';
import ProfileImage from '../components/ui/ProfileImage';
import type { ProfilePhotoInput } from '../services/profilePhotos';
import Avatar from '../components/ui/Avatar';
import { Settings, Camera, Plus, Edit2, LogOut, Check, X, Image as ImageIcon } from 'lucide-react-native';
import VerifiedBadge from '../components/ui/VerifiedBadge';
import { fetchUserProfile, saveUserPhotos, updateBasicProfile } from '../services/users';
import { logoutUser } from '../services/auth';
import { getUserCache } from '../utils/storage';
import { getLocationName } from '../utils/location';
import { User } from '../data/mockData';

const AVATAR_OPTIONS: string[] = [];

export default function ProfileScreen() {
  const router = useRouter();

  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isAvailable, setIsAvailable] = useState(true);
  const [profileAvatar, setProfileAvatar] = useState('');
  const [chosenPhotos, setChosenPhotos] = useState<string[]>([]);
  const [photoError, setPhotoError] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoProgress, setPhotoProgress] = useState(0);
  const [lastPhoto, setLastPhoto] = useState<ProfilePhotoInput | null>(null);
  const photoWriteInFlight = React.useRef(false);
  const [photoModalVisible, setPhotoModalVisible] = useState(false);
  const [bioModalVisible, setBioModalVisible] = useState(false);
  const [bioInput, setBioInput] = useState('');
  const [savingBio, setSavingBio] = useState(false);

  useEffect(() => {
    let isMounted = true;
    const loadProfile = async () => {
      const cached = await getUserCache();
      if (cached && isMounted) {
        setCurrentUser({ ...cached, isVerified: false, profileVerified: false, verified: false, verificationStatus: 'unverified' });
        if (cached.avatar) setProfileAvatar(cached.avatar);
        if (cached.profilePhotos) setChosenPhotos(cached.profilePhotos);
      }

      const remote = await fetchUserProfile();
      if (remote && isMounted) {
        setCurrentUser(remote);
        if (remote.avatar) setProfileAvatar(remote.avatar);
        if (remote.profilePhotos && remote.profilePhotos.length > 0) {
          setChosenPhotos(remote.profilePhotos);
        }
      }
    };

    loadProfile();
    return () => {
      isMounted = false;
    };
  }, []);

  const handleSelectPhoto = async (photo: ProfilePhotoInput) => {
    if (photoWriteInFlight.current) return;
    photoWriteInFlight.current = true;
    setLastPhoto(photo);
    setUploadingPhoto(true);
    setPhotoProgress(0);
    setPhotoError('');
    try {
      const updated: ProfilePhotoInput[] = [photo, ...chosenPhotos.filter((old) => old !== photo)].slice(0, 4);
      const saved = await saveUserPhotos(updated, setPhotoProgress);
      setProfileAvatar(saved[0] || '');
      setChosenPhotos(saved);
      setLastPhoto(null);
      setPhotoModalVisible(false);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Could not save the photo. Try again.');
    } finally {
      photoWriteInFlight.current = false;
      setUploadingPhoto(false);
    }
  };

  const handlePickPhotoFromGallery = async () => {
    if (photoWriteInFlight.current) return;
    setPhotoError('');
    try {
      if (Platform.OS !== 'web') {
        const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) { setPhotoError('Allow access to choose a profile photo.'); return; }
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });
      if (!result.canceled && result.assets[0]) await handleSelectPhoto(result.assets[0]);
    } catch {
      setPhotoError('Could not open your photo library. Try again.');
    }
  };

  const handleLogout = async () => {
    await logoutUser();
    router.replace('/onboarding/email');
  };

  const handleAddVibe = () => {
    router.push('/onboarding/interests');
  };

  const handleOpenBioEdit = () => {
    setBioInput(currentUser?.bio || '');
    setBioModalVisible(true);
  };

  const handleSaveBio = async () => {
    const trimmed = bioInput.trim();
    setSavingBio(true);
    try {
      await updateBasicProfile({ bio: trimmed });
      setCurrentUser((prev) => (prev ? { ...prev, bio: trimmed } : prev));
      setBioModalVisible(false);
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Could not update bio');
    } finally {
      setSavingBio(false);
    }
  };

  const name = currentUser?.name || 'Vibe User';
  const age = currentUser?.age || 23;
  const bio = currentUser?.bio || 'Living life with good vibes ✨';
  const vibes = currentUser?.vibes && currentUser.vibes.length > 0 ? currentUser.vibes : ['Gaming', 'Music'];
  const intents = currentUser?.connectionIntents && currentUser.connectionIntents.length > 0
    ? currentUser.connectionIntents
    : [currentUser?.intent || 'Dating'];
  const isVerified = Boolean(currentUser?.profileVerified || currentUser?.verificationStatus === 'verified');

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Gradient header */}
        <View style={styles.heroHeader}>
          <View style={styles.headerActions}>
            <TouchableOpacity onPress={handleLogout} style={styles.headerBtn} activeOpacity={0.7}>
              <LogOut size={19} color={D.ink} />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => router.push('/settings')} style={styles.headerBtn} activeOpacity={0.7}>
              <Settings size={20} color={D.ink} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Avatar + name */}
        <View style={styles.profileSummary}>
          <TouchableOpacity onPress={() => setPhotoModalVisible(true)} activeOpacity={0.85} style={styles.avatarWrapper}>
            <View style={styles.avatarRing}>
              <Avatar source={profileAvatar} size={78} />
            </View>
            <View style={styles.editAvatarBtn}>
              <Camera size={14} color="#FFFFFF" />
            </View>
          </TouchableOpacity>

          <View style={styles.nameRow}>
            <Text style={styles.nameText}>
              {name}, {age}
            </Text>
            {isVerified && <VerifiedBadge size={20} />}
          </View>
          {getLocationName(currentUser?.location) ? (
            <Text style={styles.usernameText}>{getLocationName(currentUser?.location)}</Text>
          ) : null}

          <TouchableOpacity onPress={handleOpenBioEdit} style={styles.editProfileBtn} activeOpacity={0.8}>
            <Text style={styles.editProfileText}>Edit profile</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.cards}>
          {/* Availability Switch */}
          <View style={[styles.card, styles.statusCard]}>
            <View style={styles.statusLabelContainer}>
              <View style={[styles.statusDot, { backgroundColor: isAvailable ? Colors.success : Colors.textMuted }]} />
              <Text style={styles.statusLabelText}>
                {isAvailable ? 'Available to Talk Now' : 'Offline / Invisible'}
              </Text>
            </View>
            <ToggleSwitch value={isAvailable} onValueChange={setIsAvailable} accessibilityLabel="Available to Talk Now" />
          </View>

          {/* About */}
          <TouchableOpacity onPress={handleOpenBioEdit} activeOpacity={0.8} style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>ABOUT</Text>
              <Edit2 size={15} color={Colors.pink} />
            </View>
            <Text style={styles.bioText}>{bio}</Text>
          </TouchableOpacity>

          {/* My Vibes tags */}
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>MY VIBES</Text>
            </View>
            <View style={styles.vibesGrid}>
              {vibes.map((v) => (
                <View key={v} style={styles.vibePill}>
                  <Text style={styles.vibePillText}>{v}</Text>
                </View>
              ))}
              <TouchableOpacity onPress={handleAddVibe} style={styles.addVibePill} activeOpacity={0.7}>
                <Plus size={14} color={Colors.pink} style={{ marginRight: 4 }} />
                <Text style={styles.addVibePillText}>Add more</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Looking For goals */}
          <TouchableOpacity onPress={() => router.push('/onboarding/intent')} activeOpacity={0.8} style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>LOOKING FOR</Text>
              <Edit2 size={15} color={Colors.pink} />
            </View>
            <View style={styles.vibesGrid}>
              {intents.map((goal) => (
                <View key={goal} style={styles.vibePill}>
                  <Text style={styles.vibePillText}>{goal}</Text>
                </View>
              ))}
            </View>
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Photo Picker Modal */}
      <Modal animationType="slide" transparent={true} visible={photoModalVisible} onRequestClose={() => setPhotoModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Choose Avatar / Photo</Text>
              <TouchableOpacity onPress={() => setPhotoModalVisible(false)} style={styles.closeBtn}>
                <X size={20} color={Colors.text} />
              </TouchableOpacity>
            </View>

            {photoError ? <Text accessibilityRole="alert" style={{ color: Colors.darkPink }}>{photoError}</Text> : null}
            {uploadingPhoto ? <Text accessibilityLiveRegion="polite">{photoProgress < 1 ? `Uploading photo… ${Math.round(photoProgress * 100)}%` : 'Saving photo…'}</Text> : null}
            {photoError && lastPhoto && !uploadingPhoto ? (
              <TouchableOpacity onPress={() => { if (lastPhoto) void handleSelectPhoto(lastPhoto); }}>
                <Text style={{ color: Colors.darkPink, fontWeight: '700' }}>Retry upload</Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity onPress={handlePickPhotoFromGallery} disabled={uploadingPhoto} style={styles.galleryButton} activeOpacity={0.8}>
              <ImageIcon size={20} color={Colors.pink} style={{ marginRight: 8 }} />
              <Text style={styles.galleryButtonText}>Upload from Phone Gallery</Text>
            </TouchableOpacity>

            {AVATAR_OPTIONS.length > 0 && (
              <>
                <Text style={styles.sectionSubtitle}>Or choose from presets:</Text>
                <View style={styles.avatarsGrid}>
                  {AVATAR_OPTIONS.map((uri, idx) => (
                    <TouchableOpacity key={idx} onPress={() => handleSelectPhoto(uri)} style={styles.avatarThumbnailWrapper}>
                      <ProfileImage uri={uri} style={styles.avatarThumbnail} />
                      {profileAvatar === uri && (
                        <View style={styles.activeCheckBadge}>
                          <Check size={14} color={Colors.white} />
                        </View>
                      )}
                    </TouchableOpacity>
                  ))}
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>

      {/* Bio Edit Modal */}
      <Modal animationType="fade" transparent={true} visible={bioModalVisible} onRequestClose={() => setBioModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Edit Bio</Text>
              <TouchableOpacity onPress={() => setBioModalVisible(false)} style={styles.closeBtn}>
                <X size={20} color={Colors.text} />
              </TouchableOpacity>
            </View>

            <TextInput
              style={styles.bioInputBox}
              multiline
              maxLength={250}
              placeholder="Write something about yourself..."
              placeholderTextColor={Colors.textMuted}
              value={bioInput}
              onChangeText={setBioInput}
            />

            <TouchableOpacity
              onPress={handleSaveBio}
              disabled={savingBio}
              style={[styles.saveBioBtn, savingBio && { opacity: 0.6 }]}
              activeOpacity={0.8}
            >
              <Text style={styles.saveBioBtnText}>{savingBio ? 'Saving...' : 'Save Bio'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <BottomNavBar />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: D.bg },
  scrollContent: { paddingBottom: 120 },
  heroHeader: {
    flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center',
    paddingHorizontal: 16, paddingTop: 10, paddingBottom: 4, gap: 8,
    backgroundColor: D.bg,
  },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerBtn: {
    width: 40, height: 40, borderRadius: R.pill, alignItems: 'center', justifyContent: 'center',
    backgroundColor: D.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: D.line, ...cardShadow,
  },
  profileSummary: { alignItems: 'center', paddingHorizontal: 16, paddingTop: 4, paddingBottom: 18 },
  avatarWrapper: { position: 'relative' },
  avatarRing: { padding: 3, borderRadius: R.pill, backgroundColor: D.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: D.line },
  editAvatarBtn: {
    position: 'absolute', right: -2, bottom: -2, width: 28, height: 28, borderRadius: R.pill,
    backgroundColor: D.pink, alignItems: 'center', justifyContent: 'center',
    borderWidth: 2.5, borderColor: D.bg,
  },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12 },
  nameText: { ...T.title },
  usernameText: { ...T.small, marginTop: 4 },
  editProfileBtn: {
    marginTop: 14, height: 38, paddingHorizontal: 24, borderRadius: R.pill,
    backgroundColor: D.pink, alignItems: 'center', justifyContent: 'center',
  },
  editProfileText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  cards: { paddingHorizontal: 16, gap: 12 },
  card: { ...card, padding: 14 },
  statusCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  statusLabelContainer: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  statusLabelText: { ...T.rowTitle },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  cardTitle: { ...T.eyebrow },
  bioText: { ...T.body },
  vibesGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  vibePill: { backgroundColor: D.pink50, borderRadius: R.pill, paddingHorizontal: 12, paddingVertical: 7 },
  vibePillText: { fontSize: 12.5, fontWeight: '600', color: D.pink600 },
  addVibePill: {
    flexDirection: 'row', alignItems: 'center', borderRadius: R.pill, paddingHorizontal: 12, paddingVertical: 7,
    borderWidth: 1.5, borderColor: D.pink100, borderStyle: 'dashed',
  },
  addVibePillText: { fontSize: 12.5, fontWeight: '600', color: D.pink600 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(26,17,25,0.45)', justifyContent: 'flex-end' },
  modalContent: {
    backgroundColor: D.surface, borderTopLeftRadius: R.xl, borderTopRightRadius: R.xl,
    padding: 20, paddingBottom: 32, maxHeight: '85%',
  },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  modalTitle: { ...T.headline },
  closeBtn: { padding: 6 },
  galleryButton: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: D.pink50, borderRadius: R.md, paddingVertical: 15, marginTop: 10,
  },
  galleryButtonText: { fontSize: 14, fontWeight: '600', color: D.pink600 },
  sectionSubtitle: { ...T.small, marginTop: 18, marginBottom: 10 },
  avatarsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  avatarThumbnailWrapper: { position: 'relative' },
  avatarThumbnail: { width: 64, height: 64, borderRadius: R.md },
  activeCheckBadge: {
    position: 'absolute', right: -4, bottom: -4, width: 22, height: 22, borderRadius: R.pill,
    backgroundColor: D.pink, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: D.surface,
  },
  bioInputBox: {
    borderWidth: 1.5, borderColor: D.pink100, borderRadius: R.md, padding: 12, minHeight: 96,
    fontSize: 14, lineHeight: 20, color: D.ink, textAlignVertical: 'top',
  },
  saveBioBtn: { marginTop: 14, height: 46, borderRadius: R.pill, backgroundColor: D.pink, alignItems: 'center', justifyContent: 'center' },
  saveBioBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14.5 },
});
