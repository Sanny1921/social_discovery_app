import React, { useState } from 'react';
import { View, StyleSheet, SafeAreaView, Pressable, Image, Alert, ScrollView, Dimensions } from 'react-native';
import { Text } from '../../components/ui/AppText';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Plus, X } from 'lucide-react-native';
import { Colors } from '../../constants/theme';
import Button from '../../components/ui/Button';
import OnboardingHeader from '../../components/onboarding/OnboardingHeader';
import { useOnboarding } from '../../context/OnboardingContext';
import { saveUserPhotos } from '../../services/users';

export default function PhotosScreen() {
  const router = useRouter();
  const onboarding = useOnboarding();
  const [images, setImages] = useState<(string | null)[]>([null, null, null, null, null, null]);
  const [, setLoading] = useState(false);

  const addedCount = images.filter((img) => img !== null).length;
  const isValid = addedCount >= 1;

  const handleSelectImage = async (index: number) => {
    // Request permission first
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission Denied', 'We need camera roll access to upload photos.');
      return;
    }

    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [3, 4],
        quality: 0.8,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const uri = result.assets[0].uri;
        const newImages = [...images];
        newImages[index] = uri;
        setImages(newImages);
      }
    } catch (e) {
      console.error(e);
      Alert.alert('Error', 'An error occurred while picking an image.');
    }
  };

  const handleRemoveImage = (index: number) => {
    const newImages = [...images];
    newImages[index] = null;
    
    // Shift remaining images forward so there are no empty gaps
    const filtered = newImages.filter((img) => img !== null);
    const padded = [...filtered, ...Array(6 - filtered.length).fill(null)];
    setImages(padded);
  };

  const handleContinue = async () => {
    if (!isValid) return;
    setLoading(true);
    try {
      const validPhotos = images.filter((img): img is string => img !== null);
      onboarding.setPhotos(validPhotos);
      await saveUserPhotos(validPhotos);
      router.push('/onboarding/interests');
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const slotWidth = (Dimensions.get('window').width - 58) / 2; // (Screen width - horizontal paddings - gap) / 2
  const slotHeight = slotWidth * 1.2;

  return (
    <SafeAreaView style={styles.container}>
      <OnboardingHeader progress={1} />
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.headerTextSection}>
          <Text style={styles.title}>Add your best photos</Text>
          <Text style={styles.description}>
            Add at least 1 photo. Clear face photos get more matches. Add 2 or more to unlock Talk Now voice sessions.
          </Text>
        </View>

        {/* Progress label */}
        <View style={styles.progressLabelContainer}>
          <Text style={styles.progressLabelText}>
            {addedCount >= 1 ? (
              <Text style={styles.successText}>
                {addedCount} of 6 photos added {addedCount >= 2 ? '✓ (Talk Now unlocked)' : '✓'}
              </Text>
            ) : (
              <Text style={styles.progressText}>Add at least 1 photo to continue</Text>
            )}
          </Text>
        </View>

        {/* 6 Slot Grid */}
        <View style={styles.grid}>
          {images.map((imageUri, index) => {
            const isMain = index === 0 && imageUri !== null;
            return (
              <View
                key={index}
                style={[
                  styles.slot,
                  { width: slotWidth, height: slotHeight },
                  imageUri ? styles.slotWithImage : styles.slotEmpty,
                  !imageUri && index === addedCount ? styles.slotNext : null,
                ]}
              >
                {imageUri ? (
                  <View style={styles.imageWrapper}>
                    <Image source={{ uri: imageUri }} style={styles.image} resizeMode="cover" />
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
            Tip: good light, no sunglasses. You will verify with a quick selfie next.
          </Text>
        </View>

        <Button
          onPress={handleContinue}
          title={addedCount >= 1 ? 'Continue' : 'Add at least 1 photo'}
          disabled={!isValid}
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
    rowGap: 16,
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
