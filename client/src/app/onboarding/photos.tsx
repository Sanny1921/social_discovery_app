import React, { useEffect, useRef, useState } from 'react';
import { View, StyleSheet, Pressable, Platform, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '../../components/ui/AppText';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Plus, X } from 'lucide-react-native';
import { Colors } from '../../constants/theme';
import Button from '../../components/ui/Button';
import OnboardingHeader from '../../components/onboarding/OnboardingHeader';
import { useOnboarding } from '../../context/OnboardingContext';
import ProfileImage from '../../components/ui/ProfileImage';
import { getUserCache } from '../../utils/storage';
import { profilePhotoPreview, type ProfilePhotoInput } from '../../services/profilePhotos';
import { saveUserPhotos } from '../../services/users';

export default function PhotosScreen() {
  const router = useRouter();
  const onboarding = useOnboarding();
  const [images, setImages] = useState<(ProfilePhotoInput | null)[]>([null, null, null, null]);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const submitting = useRef(false);

  useEffect(() => {
    let active = true;
    getUserCache().then((cached) => {
      const previous = cached?.profilePhotos || cached?.photos;
      if (!active || !Array.isArray(previous)) return;
      const usable = previous.filter((ref: unknown) => typeof ref === 'string' && /^(https:\/\/|\/api\/profile\/photos\/)/.test(ref)).slice(0, 4);
      if (usable.length) setImages((current) => current.some(Boolean) ? current : [...usable, ...Array(4 - usable.length).fill(null)]);
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  const addedCount = images.filter(Boolean).length;
  const isValid = addedCount >= 2;

  const handleSelectImage = async (index: number) => {
    if (submitting.current) return;
    setError('');
    try {
      // On web launch inside the press gesture so browsers don't block the picker.
      if (Platform.OS !== 'web') {
        const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) { setError('Allow photo library access to choose profile photos.'); return; }
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [3, 4],
        quality: 0.8,
      });
      if (result.canceled) return;
      const photo = result.assets[0];
      if (photo.fileSize && photo.fileSize > 5 * 1024 * 1024) {
        setError('Choose a photo under 5 MB.');
        return;
      }
      setImages((prev) => prev.map((current, position) => position === index ? photo : current));
    } catch {
      setError('Could not open your photo library. Try again.');
    }
  };

  const handleRemoveImage = (index: number) => {
    if (submitting.current) return;
    setError('');
    setImages((previous) => {
      const filtered = previous.filter((image, position) => image !== null && position !== index);
      return [...filtered, ...Array(4 - filtered.length).fill(null)];
    });
  };

  const handleContinue = async () => {
    if (!isValid || submitting.current) return;
    submitting.current = true;
    setLoading(true);
    setProgress(0);
    setError('');
    try {
      const selected = images.filter((image): image is ProfilePhotoInput => image !== null);
      const saved = await saveUserPhotos(selected, setProgress);
      onboarding.setPhotos(saved);
      router.push('/onboarding/interests');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save photos. Try again.');
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <OnboardingHeader progress={1} />
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.headerTextSection}>
          <Text style={styles.title}>Add your best photos</Text>
          <Text style={styles.description}>
            Add at least 2. Clear face photos get more matches.
          </Text>
        </View>

        {/* Progress label */}
        <View style={styles.progressLabelContainer}>
          <Text style={styles.progressLabelText}>
            {addedCount >= 2 ? (
              <Text style={styles.successText}>
                {addedCount} of 4 photos added ✓
              </Text>
            ) : (
              <Text style={styles.progressText}>Add at least 2 photos to continue</Text>
            )}
          </Text>
        </View>

        {/* 4 Slot Grid */}
        <View style={styles.grid}>
          {images.map((imageUri, index) => {
            const isMain = index === 0;
            return (
              <View
                key={index}
                style={[
                  styles.slot,
                  { width: '47.5%', aspectRatio: 1 },
                  imageUri ? styles.slotWithImage : styles.slotEmpty,
                  !imageUri && index === addedCount ? styles.slotNext : null,
                ]}
              >
                {imageUri ? (
                  <View style={styles.imageWrapper}>
                    <ProfileImage uri={profilePhotoPreview(imageUri)} style={styles.image} resizeMode="cover" />
                    {isMain && (
                      <View style={styles.mainBadge}>
                        <Text style={styles.mainBadgeText}>Main</Text>
                      </View>
                    )}
                    <Pressable
                      onPress={() => handleRemoveImage(index)}
                      style={styles.removeButton}
                    >
                      <X size={16} color={Colors.white} strokeWidth={2.5} />
                    </Pressable>
                  </View>
                ) : (
                  <Pressable
                    onPress={() => handleSelectImage(index)}
                    style={styles.emptyWrapper}
                  >
                    {isMain && (
                      <View style={styles.mainBadge}>
                        <Text style={styles.mainBadgeText}>Main</Text>
                      </View>
                    )}
                    <View style={styles.plusCircle}>
                      <Plus size={24} color={Colors.pink} strokeWidth={2.5} />
                    </View>
                    <Text style={styles.addPhotoText}>Add photo</Text>
                  </Pressable>
                )}
              </View>
            );
          })}
        </View>

        {/* Photo tip */}
        <View style={styles.tipsCard}>
          <Text style={styles.tipText}>
            Tip: choose well-lit photos. You can change them later in your profile.
          </Text>
        </View>

        {error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}
        {loading ? <Text accessibilityLiveRegion="polite" style={styles.progressText}>{progress < 1 ? `Uploading photos… ${Math.round(progress * 100)}%` : 'Saving photos…'}</Text> : null}
        <Button
          onPress={handleContinue}
          title="Continue"
          disabled={!isValid || loading}
          loading={loading}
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
    paddingHorizontal: 24,
    paddingTop: 20,
    paddingBottom: 40,
  },
  headerTextSection: {
    width: '100%',
    marginBottom: 20,
  },
  title: {
    fontSize: 32,
    fontWeight: '800',
    color: Colors.text,
    letterSpacing: -0.6,
    marginBottom: 8,
  },
  description: {
    fontSize: 15,
    color: Colors.textSecondary,
    fontWeight: '500',
    lineHeight: 22,
  },
  progressLabelContainer: {
    width: '100%',
    alignItems: 'flex-start',
    marginBottom: 18,
  },
  progressLabelText: {
    fontSize: 14,
    fontWeight: '700',
  },
  successText: {
    color: Colors.success,
  },
  progressText: {
    color: Colors.pink,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 14,
    marginBottom: 32,
  },
  slot: {
    borderRadius: 24,
    overflow: 'hidden',
    position: 'relative',
  },
  slotWithImage: {
    backgroundColor: Colors.white,
    borderWidth: 1.5,
    borderColor: Colors.border,
  },
  slotEmpty: {
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: '#F3B4CB',
    backgroundColor: Colors.white,
  },
  slotNext: {
    borderColor: '#E8407F',
    backgroundColor: '#FFE4EC',
  },
  imageWrapper: {
    flex: 1,
    position: 'relative',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  removeButton: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(36, 33, 36, 0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyWrapper: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  plusCircle: {
    width: 44,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  addPhotoText: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.pink,
  },
  mainBadge: {
    position: 'absolute',
    top: 12,
    left: 12,
    backgroundColor: Colors.white,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  mainBadgeText: {
    color: Colors.darkPink,
    fontSize: 12,
    fontWeight: '800',
  },
  errorText: { color: Colors.darkPink, marginBottom: 12 },
  submitBtn: {
    width: '100%',
  },
  tipsCard: {
    width: '100%',
    backgroundColor: '#FFE4EC',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 24,
  },
  tipsTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.text,
    marginBottom: 10,
  },
  tipRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: 6,
  },
  tipCheck: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.success,
  },
  tipText: {
    fontSize: 14,
    fontWeight: '500',
    color: Colors.darkPink,
    lineHeight: 20,
  },
});
