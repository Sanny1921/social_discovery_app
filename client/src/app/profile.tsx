import React, { useState, useEffect } from 'react';
import { View, StyleSheet, ScrollView, Switch, TouchableOpacity, Platform, Modal, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text, TextInput } from '../components/ui/AppText';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, Gradients } from '../constants/theme';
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
  const lastPhoto = React.useRef<ProfilePhotoInput | null>(null);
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
    lastPhoto.current = photo;
    setUploadingPhoto(true);
    setPhotoProgress(0);
    setPhotoError('');
    try {
      const updated: ProfilePhotoInput[] = [photo, ...chosenPhotos.filter((old) => old !== photo)].slice(0, 4);
      const saved = await saveUserPhotos(updated, setPhotoProgress);
      setProfileAvatar(saved[0] || '');
      setChosenPhotos(saved);
      lastPhoto.current = null;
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
        <LinearGradient
          colors={Gradients.brand}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.heroHeader}
        >
          <View style={styles.headerActions}>
            <TouchableOpacity onPress={handleLogout} style={styles.headerBtn} activeOpacity={0.7}>
              <LogOut size={20} color={Colors.white} />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => router.push('/settings')} style={styles.headerBtn} activeOpacity={0.7}>
              <Settings size={22} color={Colors.white} />
            </TouchableOpacity>
          </View>
        </LinearGradient>

        {/* Avatar + name */}
        <View style={styles.profileSummary}>
          <TouchableOpacity onPress={() => setPhotoModalVisible(true)} activeOpacity={0.85} style={styles.avatarWrapper}>
            <View style={styles.avatarRing}>
              <Avatar source={profileAvatar} size={136} />
            </View>
            <View style={styles.editAvatarBtn}>
              <Camera size={16} color={Colors.white} />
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
            <Switch
              value={isAvailable}
              onValueChange={setIsAvailable}
              trackColor={{ false: Colors.border, true: Colors.secondaryPink }}
              thumbColor={isAvailable ? Colors.pink : Colors.textMuted}
            />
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
            {photoError && lastPhoto.current && !uploadingPhoto ? (
              <TouchableOpacity onPress={() => { if (lastPhoto.current) void handleSelectPhoto(lastPhoto.current); }}>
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
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scrollContent: {
    paddingBottom: 110,
  },
  heroHeader: {
    height: 150,
    borderBottomLeftRadius: 36,
    borderBottomRightRadius: 36,
    paddingHorizontal: 20,
    paddingTop: 16,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  headerBtn: {
    padding: 6,
    marginLeft: 14,
  },
  profileSummary: {
    alignItems: 'center',
    marginTop: -78,
    paddingHorizontal: 20,
  },
  avatarWrapper: {
    position: 'relative',
  },
  avatarRing: {
    width: 148,
    height: 148,
    borderRadius: 74,
    borderWidth: 6,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    shadowColor: '#C2286A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
  },
  editAvatarBtn: {
    position: 'absolute',
    right: 4,
    bottom: 6,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Colors.pink,
    borderWidth: 3,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 14,
  },
  nameText: {
    fontSize: 28,
    fontWeight: '800',
    color: Colors.text,
    letterSpacing: -0.4,
  },
  usernameText: {
    fontSize: 15,
    color: Colors.textSecondary,
    marginTop: 4,
  },
  editProfileBtn: {
    marginTop: 14,
    paddingHorizontal: 26,
    paddingVertical: 10,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: Colors.pink,
    backgroundColor: Colors.white,
  },
  editProfileText: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.darkPink,
  },
  cards: {
    paddingHorizontal: 16,
    paddingTop: 16,
    gap: 12,
  },
  statusCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  statusLabelContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 8,
  },
  statusLabelText: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.text,
  },
  card: {
    backgroundColor: Colors.white,
    borderRadius: 24,
    padding: 18,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  cardTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.darkPink,
    letterSpacing: 1.2,
  },
  bioText: {
    fontSize: 16,
    color: Colors.text,
    lineHeight: 23,
  },
  vibesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  vibePill: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.white,
  },
  vibePillText: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.darkPink,
  },
  addVibePill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: Colors.pink,
  },
  addVibePillText: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.pink,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: Colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: '80%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.text,
  },
  closeBtn: {
    padding: 4,
  },
  galleryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.lightPink,
    paddingVertical: 14,
    borderRadius: 14,
    marginBottom: 16,
  },
  galleryButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: Colors.pink,
  },
  sectionSubtitle: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginBottom: 12,
  },
  avatarsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    justifyContent: 'center',
    paddingBottom: 20,
  },
  avatarThumbnailWrapper: {
    position: 'relative',
    width: 80,
    height: 80,
    borderRadius: 40,
    overflow: 'hidden',
  },
  avatarThumbnail: {
    width: '100%',
    height: '100%',
  },
  activeCheckBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    backgroundColor: Colors.pink,
    width: 22,
    height: 22,
    borderRadius: 11,
    justifyContent: 'center',
    alignItems: 'center',
  },
  bioInputBox: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    padding: 14,
    minHeight: 110,
    fontSize: 15,
    color: Colors.text,
    textAlignVertical: 'top',
    backgroundColor: Colors.background,
    marginBottom: 16,
  },
  saveBioBtn: {
    backgroundColor: Colors.pink,
    borderRadius: 24,
    paddingVertical: 14,
    alignItems: 'center',
  },
  saveBioBtnText: {
    color: Colors.white,
    fontSize: 16,
    fontWeight: '700',
  },
});
