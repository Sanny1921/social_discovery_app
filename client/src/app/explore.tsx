import ProfileImage from '../components/ui/ProfileImage';
import React, { useState, useCallback, useRef } from 'react';
import { View, StyleSheet, ScrollView, TouchableOpacity, Image, ActivityIndicator, RefreshControl, Dimensions, Modal, Platform, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '../components/ui/AppText';
import { useRouter, useFocusEffect } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, Gradients } from '../constants/theme';
import { getUserCache } from '../utils/storage';
import { getLocationName, formatLocationName } from '../utils/location';
import BottomNavBar from '../components/ui/BottomNavBar';
import VerifiedBadge from '../components/ui/VerifiedBadge';
import {
  MapPin,
  Sparkles,
  Zap,
  MessageCircle,
  Heart,
  X,
  UserX,
  Settings,
} from 'lucide-react-native';
import { fetchDiscoverySnapshot, fetchIntentOptions } from '../services/matching';
import { User } from '../data/mockData';
import { blockUser } from '../services/chat';

const { width } = Dimensions.get('window');

export default function DiscoverScreen() {
  const router = useRouter();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeFilter, setActiveFilter] = useState('');
  const [activeMood, setActiveMood] = useState('');
  const [intentOptions, setIntentOptions] = useState<{ id: string; name: string }[]>([]);
  const [moods, setMoods] = useState<string[]>([]);
  const discoveryRequest = useRef(0);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [detailModalVisible, setDetailModalVisible] = useState(false);
  const [myLocation, setMyLocation] = useState('');

  const [locationRequired, setLocationRequired] = useState(false);
  const [feedError, setFeedError] = useState('');
  const loadFeed = useCallback(async () => {
    const requestId = ++discoveryRequest.current;
    setFeedError('');
    try {
      const [result, cached, options] = await Promise.all([
        fetchDiscoverySnapshot(30, activeFilter || undefined, activeMood || undefined),
        getUserCache(), fetchIntentOptions().catch(() => null),
      ]);
      if (requestId !== discoveryRequest.current) return;
      setUsers(result.users);
      setMoods(result.moods);
      if (options) setIntentOptions(options);
      setLocationRequired(result.locationRequired);
      setMyLocation(result.locationRequired ? '' : getLocationName(cached?.location));
    } catch (error) {
      if (requestId !== discoveryRequest.current) return;
      setFeedError(error instanceof Error ? error.message : 'Unable to load nearby profiles.');
      setUsers([]);
    } finally {
      if (requestId === discoveryRequest.current) { setLoading(false); setRefreshing(false); }
    }
  }, [activeFilter, activeMood]);

  useFocusEffect(useCallback(() => { void loadFeed(); return () => { ++discoveryRequest.current; }; }, [loadFeed]));
  const openLocation = () => router.push({ pathname: '/onboarding/manual-location', params: { returnTo: 'explore' } });

  const handleRefresh = () => {
    setRefreshing(true);
    loadFeed();
  };

  const filteredUsers = users;

  const handleOpenProfile = (user: User) => {
    setSelectedUser(user);
    setDetailModalVisible(true);
  };

  const handleStartTalkNow = (topic?: string) => {
    setDetailModalVisible(false);
    router.push({
      pathname: '/talk-now',
      params: { initialTopic: topic || 'General' },
    });
  };

  const handleDirectChat = (user: User) => {
    setDetailModalVisible(false);
    const sharedTopic = user.vibes && user.vibes.length > 0 ? user.vibes[0] : 'General';
    router.push({
      pathname: '/chats/[id]',
      params: { id: user.id, topic: sharedTopic },
    });
  };

  // Local-only "pass": hides the card for this session. No request is sent; it can reappear after a refresh.
  const handlePass = (userId: string) => {
    setUsers((prev) => prev.filter((u) => u.id !== userId));
  };

  const handleBlockUser = (userId: string) => {
    const message = 'Block this user? You will no longer see each other in Explore or chat.';
    const confirmBlock = async () => {
      try {
        await blockUser(userId);
        setUsers((prev) => prev.filter((u) => u.id !== userId));
        setDetailModalVisible(false);
      } catch (error) {
        const detail = error instanceof Error ? error.message : 'Try again.';
        if (Platform.OS === 'web') window.alert(detail);
        else Alert.alert('Could not block user', detail);
      }
    };
    if (Platform.OS === 'web') {
      if (window.confirm(message)) void confirmBlock();
    } else {
      Alert.alert('Block User', message, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Block', style: 'destructive', onPress: confirmBlock },
      ]);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerSubtitle}>Near you</Text>
          <TouchableOpacity style={styles.locationRow} activeOpacity={0.7} onPress={openLocation}>
            <Text style={styles.locationTitle}>{myLocation || 'Set location'}</Text>
            <Text style={styles.locationCaret}>▾</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={styles.settingsBtn}
          onPress={() => router.push('/settings')}
          activeOpacity={0.8}
        >
          <Settings size={20} color={Colors.text} />
        </TouchableOpacity>
      </View>

      {/* Filter Tabs */}
      <View style={styles.filterSection}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterScroll}>
          {[{ id: '', name: 'All' }, ...intentOptions].map((tab) => {
            const isActive = activeFilter === tab.id;
            return (
              <TouchableOpacity
                key={tab.id}
                style={[styles.filterChip, isActive && styles.filterChipActive]}
                onPress={() => setActiveFilter(tab.id)}
                activeOpacity={0.7}
              >
                <Text style={[styles.filterChipText, isActive && styles.filterChipTextActive]}>{tab.name}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {moods.length > 0 || activeMood ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={styles.filterScroll}>
          {['', ...new Set([...moods, ...(activeMood ? [activeMood] : [])])].map((mood) => (
            <TouchableOpacity key={mood || 'any'} style={[styles.filterChip, activeMood === mood && styles.filterChipActive]} onPress={() => setActiveMood(mood)}>
              <Text style={[styles.filterChipText, activeMood === mood && styles.filterChipTextActive]}>{mood || 'Any Talk Now mood'}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      ) : null}

      {/* Main Discover Feed */}
      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={Colors.pink} />
          <Text style={styles.loadingText}>Scanning nearby vibes...</Text>
        </View>
      ) : filteredUsers.length === 0 ? (
        <View style={styles.emptyContainer}>
          <View style={styles.emptyIconCircle}>
            <Sparkles size={40} color={Colors.pink} />
          </View>
          <Text style={styles.emptyTitle}>{locationRequired ? 'Set your location' : feedError ? 'Discovery unavailable' : 'No nearby profiles yet'}</Text>
          <Text style={styles.emptySubtitle}>
            {locationRequired ? 'Choose or update your saved location to see nearby people.' : feedError || 'Try another filter or discovery distance.'}
          </Text>
          <TouchableOpacity
            style={styles.emptyActionBtn}
            onPress={locationRequired ? openLocation : feedError ? handleRefresh : () => router.push('/talk-now')}
            activeOpacity={0.8}
          >
            <Zap size={20} color={Colors.white} fill={Colors.white} />
            <Text style={styles.emptyActionText}>{locationRequired ? "Set location" : feedError ? "Retry" : "Start Talk Now"}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView
          style={styles.feedScroll}
          contentContainerStyle={styles.feedContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={Colors.pink} />}
        >
          {filteredUsers.map((user) => {
            const displayPhoto = (user.profilePhotos && user.profilePhotos[0]) || user.avatar;
            const primaryVibe = user.vibes && user.vibes.length > 0 ? user.vibes[0] : 'General';
            const distanceLabel = user.distance || 'Distance unavailable';

            return (
              <View key={user.id}>
                <TouchableOpacity
                  style={styles.profileCard}
                  activeOpacity={0.92}
                  onPress={() => handleOpenProfile(user)}
                >
                  <View style={styles.cardImageContainer}>
                    {displayPhoto ? (
                      <ProfileImage uri={displayPhoto} style={styles.cardImage} resizeMode="cover" />
                    ) : (
                      <LinearGradient
                        colors={Gradients.avatar}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.cardImageFallback}
                      />
                    )}

                    {/* Top badges */}
                    <View style={styles.cardTopRow}>
                      {user.online ? (
                        <View style={styles.onlineBadge}>
                          <View style={styles.onlineDot} />
                          <Text style={styles.onlineText}>Online</Text>
                        </View>
                      ) : (
                        <View />
                      )}
                      <View style={styles.distanceBadge}>
                        <Text style={styles.distanceText}>{distanceLabel}</Text>
                      </View>
                    </View>

                    {/* Dark gradient + name */}
                    <LinearGradient
                      colors={['rgba(90,10,50,0)', 'rgba(90,10,50,0.85)']}
                      style={styles.cardInfoOverlay}
                    >
                      <View style={styles.nameRow}>
                        <Text style={styles.userName}>{user.name}</Text>
                        {user.age > 0 && <Text style={styles.userAge}>, {user.age}</Text>}
                        {user.verificationStatus === 'verified' && (
                          <Text style={styles.verifiedTick}>  ✓</Text>
                        )}
                      </View>

                      {user.bio ? (
                        <Text style={styles.userBio} numberOfLines={2}>
                          {user.bio}
                        </Text>
                      ) : null}

                      <View style={styles.vibesContainer}>
                        {(user.vibes || []).slice(0, 3).map((vibe, idx) => (
                          <View key={idx} style={styles.vibeBadge}>
                            <Text style={styles.vibeBadgeText}>{vibe}</Text>
                          </View>
                        ))}
                      </View>
                    </LinearGradient>
                  </View>
                </TouchableOpacity>

                {/* Action row */}
                <View style={styles.cardActionRow}>
                  <TouchableOpacity
                    style={styles.passBtn}
                    onPress={() => handlePass(user.id)}
                    activeOpacity={0.8}
                  >
                    <X size={26} color={Colors.textSecondary} strokeWidth={2.5} />
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.heartBtn}
                    onPress={() => handleDirectChat(user)}
                    activeOpacity={0.8}
                  >
                    <LinearGradient
                      colors={Gradients.brand}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={StyleSheet.absoluteFill}
                    />
                    <View style={{ zIndex: 2 }}>
                      <Heart size={32} color={Colors.white} fill={Colors.white} />
                    </View>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.talkNowBtn}
                    onPress={() => handleStartTalkNow(primaryVibe)}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.talkNowText}>Talk</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })}
          <View style={{ height: 100 }} />
        </ScrollView>
      )}

      {/* Detailed Profile Modal */}
      {selectedUser && (
        <Modal
          visible={detailModalVisible}
          animationType="slide"
          transparent={false}
          onRequestClose={() => setDetailModalVisible(false)}
        >
          <SafeAreaView style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <TouchableOpacity
                onPress={() => setDetailModalVisible(false)}
                style={styles.modalCloseBtn}
                activeOpacity={0.7}
              >
                <X size={24} color={Colors.text} />
              </TouchableOpacity>
              <Text style={styles.modalTitle}>{selectedUser.name}</Text>
              <TouchableOpacity
                onPress={() => handleBlockUser(selectedUser.id)}
                style={styles.modalActionBtn}
                activeOpacity={0.7}
              >
                <UserX size={20} color={Colors.textMuted} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalScroll} contentContainerStyle={styles.modalScrollContent}>
              {/* Photo Carousel */}
              <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} style={styles.galleryScroll}>
                {(selectedUser.profilePhotos && selectedUser.profilePhotos.length > 0
                  ? selectedUser.profilePhotos
                  : [selectedUser.avatar]
                ).map((photoUrl, idx) => (
                  <ProfileImage key={idx} uri={photoUrl} style={styles.galleryImage} resizeMode="cover" />
                ))}
              </ScrollView>

              {/* Bio & Details */}
              <View style={styles.modalDetails}>
                <View style={styles.modalNameRow}>
                  <Text style={styles.modalName}>{selectedUser.name}</Text>
                  {selectedUser.age > 0 && <Text style={styles.modalAge}>, {selectedUser.age}</Text>}
                  {selectedUser.verificationStatus === 'verified' && <VerifiedBadge size={18} />}
                </View>

                <View style={styles.locationBadgeRow}>
                  <MapPin size={15} color={Colors.pink} />
                  <Text style={styles.locationBadgeText}>
                    {selectedUser.distance || 'Nearby'} • {formatLocationName(selectedUser.location)}
                  </Text>
                </View>

                {selectedUser.bio && (
                  <View style={styles.sectionBox}>
                    <Text style={styles.sectionHeading}>About</Text>
                    <Text style={styles.bioBody}>{selectedUser.bio}</Text>
                  </View>
                )}

                {/* Intent & Goal */}
                <View style={styles.sectionBox}>
                  <Text style={styles.sectionHeading}>Looking For</Text>
                  <View style={styles.intentsRow}>
                    {(selectedUser.connectionIntents || [selectedUser.intent] || ['Friendship']).map((goal, idx) => (
                      <View key={idx} style={styles.intentChip}>
                        <Heart size={14} color={Colors.pink} fill={Colors.pink} />
                        <Text style={styles.intentChipText}>{goal}</Text>
                      </View>
                    ))}
                  </View>
                </View>

                {/* Vibes & Interests */}
                <View style={styles.sectionBox}>
                  <Text style={styles.sectionHeading}>Vibes & Interests</Text>
                  <View style={styles.vibesGrid}>
                    {(selectedUser.vibes || []).map((vibe, idx) => (
                      <View key={idx} style={styles.vibePill}>
                        <Sparkles size={14} color={Colors.purple} />
                        <Text style={styles.vibePillText}>{vibe}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              </View>
            </ScrollView>

            {/* Modal Bottom Sticky Actions */}
            <View style={styles.modalStickyActions}>
              <TouchableOpacity
                style={styles.stickyTalkNowBtn}
                onPress={() => handleStartTalkNow(selectedUser.vibes?.[0])}
                activeOpacity={0.8}
              >
                <Zap size={18} color={Colors.white} fill={Colors.white} />
                <Text style={styles.stickyBtnText}>Talk Now</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.stickyChatBtn}
                onPress={() => handleDirectChat(selectedUser)}
                activeOpacity={0.8}
              >
                <MessageCircle size={18} color={Colors.white} />
                <Text style={styles.stickyBtnText}>Say Hello</Text>
              </TouchableOpacity>
            </View>
          </SafeAreaView>
        </Modal>
      )}

      {/* Bottom Navigation */}
      <BottomNavBar />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 22,
    paddingTop: Platform.OS === 'ios' ? 12 : 24,
    paddingBottom: 14,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  brandVibe: {
    fontSize: 24,
    fontWeight: '800',
    color: Colors.purple,
  },
  brandMatch: {
    fontSize: 24,
    fontWeight: '800',
    color: Colors.pink,
  },
  liveIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFE4EC',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    marginLeft: 8,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.pink,
    marginRight: 4,
  },
  liveText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.pink,
  },
  headerSubtitle: {
    fontSize: 14,
    color: Colors.textSecondary,
    fontWeight: '500',
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  locationCaret: {
    fontSize: 20,
    color: Colors.pink,
    fontWeight: '800',
  },
  locationTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: Colors.text,
    letterSpacing: -0.5,
  },
  settingsBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  onlineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.95)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    gap: 6,
  },
  onlineDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.success,
  },
  onlineText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.text,
  },
  passBtn: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heartBtn: {
    width: 76,
    height: 76,
    borderRadius: 38,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#C2286A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 14,
    elevation: 8,
  },
  verifiedTick: {
    fontSize: 20,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  radarQuickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.pink,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    gap: 6,
    shadowColor: Colors.pink,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 3,
  },
  radarQuickText: {
    color: Colors.white,
    fontWeight: '700',
    fontSize: 13,
  },
  filterSection: {
    paddingBottom: 14,
  },
  filterScroll: {
    paddingHorizontal: 22,
    gap: 10,
  },
  filterChip: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 22,
    backgroundColor: Colors.white,
  },
  filterChipActive: {
    backgroundColor: Colors.pink,
  },
  filterChipText: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.text,
  },
  filterChipTextActive: {
    color: Colors.white,
  },
  feedScroll: {
    flex: 1,
  },
  feedContent: {
    paddingHorizontal: 22,
    paddingTop: 4,
    gap: 18,
  },
  profileCard: {
    borderRadius: 30,
    overflow: 'hidden',
    backgroundColor: Colors.white,
    shadowColor: '#C2286A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 5,
  },
  cardImageContainer: {
    width: '100%',
    height: 470,
    position: 'relative',
  },
  cardImage: {
    width: '100%',
    height: '100%',
  },
  cardImageFallback: {
    width: '100%',
    height: '100%',
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fallbackInitials: {
    fontSize: 64,
    fontWeight: '800',
    color: Colors.textMuted,
  },
  cardTopRow: {
    position: 'absolute',
    top: 14,
    left: 14,
    right: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    zIndex: 2,
  },
  distanceBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.95)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    gap: 4,
  },
  distanceText: {
    color: Colors.text,
    fontSize: 13,
    fontWeight: '700',
  },
  cardInfoOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 20,
    paddingTop: 70,
    paddingBottom: 20,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  userName: {
    fontSize: 30,
    fontWeight: '800',
    color: Colors.white,
  },
  userAge: {
    fontSize: 30,
    fontWeight: '800',
    color: Colors.white,
  },
  userBio: {
    fontSize: 15,
    color: 'rgba(255,255,255,0.92)',
    marginTop: 4,
    lineHeight: 21,
  },
  vibesContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
  },
  vibeBadge: {
    backgroundColor: 'rgba(255,255,255,0.22)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 14,
  },
  vibeBadgeText: {
    color: Colors.white,
    fontSize: 13,
    fontWeight: '600',
  },
  cardActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 18,
    marginTop: 16,
  },
  talkNowBtn: {
    height: 62,
    minWidth: 100,
    paddingHorizontal: 28,
    borderRadius: 31,
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  talkNowText: {
    color: Colors.darkPink,
    fontWeight: '800',
    fontSize: 18,
  },
  chatIconBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 15,
    color: Colors.textSecondary,
    fontWeight: '500',
  },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  emptyIconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#FFE4EC',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: Colors.text,
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 14,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 24,
  },
  emptyActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.pink,
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 20,
    gap: 8,
  },
  emptyActionText: {
    color: Colors.white,
    fontWeight: '700',
    fontSize: 15,
  },
  modalContainer: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  modalCloseBtn: {
    padding: 6,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: Colors.text,
  },
  modalActionBtn: {
    padding: 6,
  },
  modalScroll: {
    flex: 1,
  },
  modalScrollContent: {
    paddingBottom: 100,
  },
  galleryScroll: {
    width: width,
    height: 380,
  },
  galleryImage: {
    width: width,
    height: 380,
  },
  modalDetails: {
    padding: 20,
  },
  modalNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  modalName: {
    fontSize: 26,
    fontWeight: '800',
    color: Colors.text,
  },
  modalAge: {
    fontSize: 24,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  locationBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 6,
  },
  locationBadgeText: {
    fontSize: 13,
    color: Colors.textSecondary,
    fontWeight: '500',
  },
  sectionBox: {
    marginTop: 20,
  },
  sectionHeading: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  bioBody: {
    fontSize: 15,
    color: Colors.text,
    lineHeight: 22,
  },
  intentsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  intentChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFE4EC',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    gap: 6,
  },
  intentChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.pink,
  },
  vibesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  vibePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F3E8FF',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    gap: 6,
  },
  vibePillText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.purple,
  },
  modalStickyActions: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: Colors.white,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    flexDirection: 'row',
    padding: 16,
    gap: 12,
  },
  stickyTalkNowBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.pink,
    paddingVertical: 14,
    borderRadius: 16,
    gap: 8,
  },
  stickyChatBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.purple,
    paddingVertical: 14,
    borderRadius: 16,
    gap: 8,
  },
  stickyBtnText: {
    color: Colors.white,
    fontWeight: '700',
    fontSize: 15,
  },
});
