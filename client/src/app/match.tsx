import React, { useState, useEffect } from 'react';
import { View, StyleSheet, Animated, Platform, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '../components/ui/AppText';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, Gradients } from '../constants/theme';
import Button from '../components/ui/Button';
import Avatar from '../components/ui/Avatar';
import { Sparkles, ArrowLeft, Heart } from 'lucide-react-native';
import { findVibeMatch, fetchDiscoveryFeed } from '../services/matching';
import { User } from '../data/mockData';
import VerifiedBadge from '../components/ui/VerifiedBadge';
import { getUserCache } from '../utils/storage';
import { getLocationName } from '../utils/location';

import { cancelTalkNowSession } from '../services/talkNow';
import { connectSocket, getSocket } from '../services/socket';
import { safeBack, useSafeHardwareBack } from '../utils/navigation';

export default function MatchScreen() {
  const router = useRouter();
  useSafeHardwareBack(router, '/talk-now');
  const params = useLocalSearchParams();
  const topic = (params.topic as string) || 'Gaming';

  const matchId = (params.matchId as string) || '';
  const matchedUserIdParam = (params.userId as string) || '';
  const [currentMatchId, setCurrentMatchId] = useState(matchId);

  const [status, setStatus] = useState<'searching' | 'matched'>(matchId ? 'matched' : 'searching');
  const [myAvatar, setMyAvatar] = useState('');

  useEffect(() => {
    getUserCache().then((cached) => {
      if (cached?.avatar) setMyAvatar(cached.avatar);
      else if (cached?.profilePhotos && cached.profilePhotos.length > 0) setMyAvatar(cached.profilePhotos[0]);
    });
  }, []);

  const [matchedUser, setMatchedUser] = useState<User | null>(null);

  useEffect(() => {
    if (matchId && matchedUserIdParam) {
      fetchDiscoveryFeed().then((feed) => {
        const found = feed.find((u) => u.id === matchedUserIdParam);
        if (found) {
          setMatchedUser(found);
        } else {
          setMatchedUser({
            id: matchedUserIdParam,
            name: 'Vibe Match Partner',
            age: 0,
            bio: `Matched on ${topic}!`,
            avatar: '',
            distance: 'Distance unavailable',
            location: '',
            online: true,
            vibes: [topic],
            likes: 0,
            commentsCount: 0,
            hasLiked: false,
            verificationStatus: 'unverified',
            verified: false,
            messages: [],
          });
        }
      });
    }
  }, [matchId, matchedUserIdParam, topic]);

  // Animation values
  const [radarScale1] = useState(() => new Animated.Value(0.5));
  const [radarOpacity1] = useState(() => new Animated.Value(0.8));
  const [radarScale2] = useState(() => new Animated.Value(0.5));
  const [radarOpacity2] = useState(() => new Animated.Value(0.8));

  const [matchedOpacity] = useState(() => new Animated.Value(0));
  const [matchedScale] = useState(() => new Animated.Value(0.9));

  useEffect(() => {
    let animations: Animated.CompositeAnimation[] = [];

    if (status === 'matched') {
      Animated.parallel([
        Animated.timing(matchedOpacity, {
          toValue: 1,
          duration: 600,
          useNativeDriver: true,
        }),
        Animated.spring(matchedScale, {
          toValue: 1,
          friction: 8,
          tension: 40,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      const a1 = Animated.loop(
        Animated.parallel([
          Animated.timing(radarScale1, {
            toValue: 2.2,
            duration: 1800,
            useNativeDriver: true,
          }),
          Animated.timing(radarOpacity1, {
            toValue: 0,
            duration: 1800,
            useNativeDriver: true,
          }),
        ])
      );

      const a2 = Animated.loop(
        Animated.sequence([
          Animated.delay(900),
          Animated.parallel([
            Animated.timing(radarScale2, {
              toValue: 2.2,
              duration: 1800,
              useNativeDriver: true,
            }),
            Animated.timing(radarOpacity2, {
              toValue: 0,
              duration: 1800,
              useNativeDriver: true,
            }),
          ]),
        ])
      );

      animations = [a1, a2];
      animations.forEach((a) => a.start());

      const setupSocketMatch = async () => {
        const socket = await connectSocket();
        if (socket) {
          socket.on('talk:matched', (data: any) => {
            if (data?.matchId) {
              setCurrentMatchId(data.matchId);
              setMatchedUser({
                id: data.userId || 'partner',
                name: data.name || 'Vibe Match Partner',
                age: data.age || 0,
                bio: data.bio || `Matched on ${topic}!`,
                avatar: data.avatar || '',
                distance: data.distance || 'Distance unavailable',
                location: getLocationName(data.location),
                online: true,
                vibes: [topic],
                likes: 0,
                commentsCount: 0,
                hasLiked: false,
                verificationStatus: 'unverified',
                verified: false,
                messages: []
              });
              setStatus('matched');
            }
          });
        }

        const result = await findVibeMatch('me', topic);
        if (result) {
          setTimeout(() => {
            setMatchedUser(result);
            setStatus('matched');
          }, 1200);
        }
      };

      setupSocketMatch();
    }

    return () => {
      animations.forEach((a) => a.stop());
      const socket = getSocket();
      if (socket) {
        socket.off('match:found');
        socket.off('talk:matched');
      }
    };
  }, [matchId, matchedUserIdParam, status, topic, radarScale1, radarOpacity1, radarScale2, radarOpacity2, matchedOpacity, matchedScale]);

  const handleStartChat = () => {
    const targetId = matchedUser?.id || matchedUserIdParam || 'partner';
    router.replace({
      pathname: '/chats/[id]',
      params: { id: targetId, topic, matchId: currentMatchId || matchId },
    });
  };

  return (
    <SafeAreaView style={styles.container} edges={['top','bottom']}>
      {status === 'matched' && (
        <LinearGradient
          colors={Gradients.brand}
          start={{ x: 0.1, y: 0 }}
          end={{ x: 0.9, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      )}
      {status === 'searching' ? (
        <View style={styles.searchingContent}>
          <TouchableOpacity onPress={() => { void cancelTalkNowSession(); safeBack(router, '/talk-now'); }} style={styles.backButton}>
            <ArrowLeft size={22} color={Colors.text} />
          </TouchableOpacity>

          {/* Radar Circles */}
          <View style={styles.radarContainer}>
            <Animated.View
              style={[
                styles.radarCircle,
                { transform: [{ scale: radarScale1 }], opacity: radarOpacity1 },
              ]}
            />
            <Animated.View
              style={[
                styles.radarCircle,
                { transform: [{ scale: radarScale2 }], opacity: radarOpacity2 },
              ]}
            />
            <View style={styles.radarCenter}>
              <Sparkles size={36} color={Colors.white} fill={Colors.white} />
            </View>
          </View>

          <View style={styles.textSection}>
            <Text style={styles.searchTitle}>Finding your vibe...</Text>
            <Text style={styles.searchSubtitle}>Looking for people who want to talk about {topic}</Text>
          </View>
        </View>
      ) : (
        <Animated.View style={[styles.matchedContent, { opacity: matchedOpacity, transform: [{ scale: matchedScale }] }]}>
          <Text style={styles.congratsTitle}>You found a vibe!</Text>
          <Text style={styles.congratsSubtitle}>
            You and {matchedUser?.name || 'your match'} both love {topic.toLowerCase()}
          </Text>

          {/* Overlapping avatars with heart */}
          <View style={styles.avatarsRow}>
            <View style={[styles.avatarRing, styles.avatarLeft]}>
              <Avatar source={myAvatar} size={132} />
            </View>
            <View style={[styles.avatarRing, styles.avatarRight]}>
              <Avatar source={matchedUser?.avatar || ''} size={132} />
            </View>
            <View style={styles.heartBadge}>
              <Heart size={24} color={Colors.pink} fill={Colors.pink} />
            </View>
          </View>

          {/* Interests Card summary */}
          <View style={styles.interestCard}>
            <Text style={styles.interestCardLabel}>SHARED INTERESTS</Text>
            <View style={styles.chipRow}>
              {[topic, ...((matchedUser?.vibes || []).filter((v) => v.toLowerCase() !== topic.toLowerCase()))].slice(0, 3).map((v) => (
                <View key={v} style={styles.chip}>
                  <Text style={styles.chipText}>{v}</Text>
                </View>
              ))}
            </View>
            <Text style={styles.matchMeta}>
              {matchedUser?.distance ? `${matchedUser.distance} away` : 'Nearby'}
              {matchedUser?.online ? ' · Online now' : ''}
            </Text>
          </View>

          {/* Action CTAs */}
          <View style={styles.actions}>
            <TouchableOpacity onPress={handleStartChat} style={styles.chatBtn} activeOpacity={0.85}>
              <Text style={styles.chatBtnText}>Start chat</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => router.replace('/talk-now')} style={styles.laterBtn} activeOpacity={0.6}>
              <Text style={styles.laterBtnText}>Maybe later</Text>
            </TouchableOpacity>
          </View>
        </Animated.View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  searchingContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    position: 'relative',
  },
  backButton: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 20 : 10,
    left: 20,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  radarContainer: {
    width: 200,
    height: 200,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    marginBottom: 40,
  },
  radarCircle: {
    position: 'absolute',
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: 'rgba(244, 95, 122, 0.18)',
  },
  radarCenter: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: Colors.pink,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: Colors.pink,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 6,
    zIndex: 10,
  },
  textSection: {
    alignItems: 'center',
    marginTop: 10,
  },
  searchTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: Colors.text,
    marginBottom: 8,
  },
  searchSubtitle: {
    fontSize: 14,
    color: Colors.textSecondary,
    fontWeight: '500',
    textAlign: 'center',
  },
  matchedContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingHorizontal: 22,
    paddingTop: 72,
  },
  congratsTitle: {
    fontSize: 34,
    fontWeight: '800',
    color: '#FFFFFF',
    textAlign: 'center',
    marginBottom: 8,
    letterSpacing: -0.5,
  },
  congratsSubtitle: {
    fontSize: 16,
    color: 'rgba(255,255,255,0.92)',
    fontWeight: '500',
    textAlign: 'center',
    marginBottom: 36,
  },
  avatarsRow: {
    width: 290,
    height: 190,
    marginBottom: 30,
  },
  avatarRing: {
    position: 'absolute',
    width: 140,
    height: 140,
    borderRadius: 70,
    borderWidth: 4,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarLeft: { left: 0, top: 0 },
  avatarRight: { right: 0, top: 48 },
  heartBadge: {
    position: 'absolute',
    left: 123,
    top: 70,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#7A0F40',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 6,
  },
  interestCard: {
    width: '100%',
    backgroundColor: Colors.white,
    borderRadius: 26,
    padding: 22,
  },
  interestCardLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.darkPink,
    letterSpacing: 1.2,
    marginBottom: 12,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  chip: {
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.white,
  },
  chipText: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.darkPink,
  },
  matchMeta: {
    fontSize: 15,
    color: Colors.textSecondary,
    fontWeight: '500',
  },
  matchBio: {
    fontSize: 13,
    color: Colors.textSecondary,
    fontWeight: '500',
    fontStyle: 'italic',
    marginTop: 10,
  },
  actions: {
    position: 'absolute',
    bottom: 40,
    left: 22,
    right: 22,
    alignItems: 'center',
    gap: 10,
  },
  chatBtn: {
    width: '100%',
    height: 58,
    borderRadius: 29,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatBtnText: {
    color: Colors.darkPink,
    fontSize: 18,
    fontWeight: '800',
  },
  laterBtn: {
    height: 48,
    justifyContent: 'center',
    alignItems: 'center',
  },
  laterBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
});
