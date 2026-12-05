import React from 'react';
import { View, StyleSheet, Dimensions } from 'react-native';
import { Text } from '../../components/ui/AppText';
import { LinearGradient } from 'expo-linear-gradient';
import { Gradients } from '../../constants/theme';

const { width } = Dimensions.get('window');

export function FindVibeArt() {
  return (
    <LinearGradient
      colors={Gradients.brandSoft}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.artBox}
    >
      <View style={styles.glow} />
      {/* Back card */}
      <View style={[styles.profileCard, styles.cardBack]}>
        <LinearGradient colors={['#FBC3D6', '#F59CBC']} style={styles.cardPhoto} />
        <View style={styles.cardLabel}>
          <Text style={styles.cardName}>Aanya, 22</Text>
          <Text style={styles.cardMeta}>1.2 km away</Text>
        </View>
      </View>
      {/* Front card */}
      <View style={[styles.profileCard, styles.cardFront]}>
        <LinearGradient colors={['#FF8DB4', '#E8407F']} style={styles.cardPhoto} />
        <View style={styles.cardLabel}>
          <Text style={styles.cardName}>Rohan, 24</Text>
          <Text style={styles.cardMeta}>Music · Travel</Text>
        </View>
      </View>
      <View style={styles.centerPill}>
        <Text style={styles.pillText}>You both love chai</Text>
      </View>
    </LinearGradient>
  );
}

export function FindVibeSlide() {
  return (
    <View style={styles.slide}>
      <FindVibeArt />

      <View style={styles.textSection}>
        <Text style={styles.titleBlack}>Find people who</Text>
        <Text style={styles.titlePink}>match your vibe.</Text>

        <Text style={styles.description}>
          {'Discover people who share the\nthings you love.'}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  slide: {
    width,
    paddingHorizontal: 24,
    alignItems: 'center',
  },
  artBox: {
    width: '100%',
    height: 330,
    borderRadius: 32,
    overflow: 'hidden',
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  glow: {
    position: 'absolute',
    top: -60,
    right: -60,
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  profileCard: {
    position: 'absolute',
    width: 130,
    height: 168,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
    shadowColor: '#7A0F40',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 14,
    elevation: 8,
  },
  cardBack: {
    left: 34,
    top: 26,
    transform: [{ rotate: '-8deg' }],
  },
  cardFront: {
    right: 30,
    top: 62,
    transform: [{ rotate: '7deg' }],
  },
  cardPhoto: {
    flex: 1,
  },
  cardLabel: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
  },
  cardName: {
    fontSize: 14,
    fontWeight: '800',
    color: '#2A1020',
  },
  cardMeta: {
    fontSize: 12,
    fontWeight: '600',
    color: '#E8407F',
    marginTop: 2,
  },
  centerPill: {
    position: 'absolute',
    bottom: 28,
    alignSelf: 'center',
    backgroundColor: '#FFFFFF',
    paddingVertical: 11,
    paddingHorizontal: 22,
    borderRadius: 22,
  },
  pillText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#E8407F',
  },

  // Text Section
  textSection: {
    alignItems: 'center',
    marginTop: 16,
    paddingHorizontal: 16,
  },
  titleBlack: {
    fontSize: 32,
    fontWeight: '800',
    color: '#2A1020',
    textAlign: 'center',
    letterSpacing: -0.6,
    lineHeight: 40,
  },
  titlePink: {
    fontSize: 34,
    fontWeight: '900',
    color: '#2A1020',
    textAlign: 'center',
    letterSpacing: -0.6,
    lineHeight: 40,
    marginTop: 1,
  },
  description: {
    fontSize: 16,
    color: '#64748B',
    fontWeight: '400',
    textAlign: 'center',
    marginTop: 14,
    lineHeight: 24,
  },
});

export default FindVibeSlide;
