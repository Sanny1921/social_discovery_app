import ProfileImage from '../components/ui/ProfileImage';
import React, { useState, useCallback, useRef } from 'react';
import { View, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, RefreshControl, Dimensions, Modal, Platform, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '../components/ui/AppText';
import { useRouter, useFocusEffect } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, Gradients } from '../constants/theme';
import { D, R, T, cardShadow, photoShadow } from '../constants/design';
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
  Flag,
} from 'lucide-react-native';
import { fetchDiscoverySnapshot, fetchIntentOptions } from '../services/matching';
import { User } from '../data/mockData';
import { blockUser } from '../services/chat';
import ReportSheet from '../components/ReportSheet';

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
  const [reportingUser, setReportingUser] = useState<User | null>(null);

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
          <Settings size={20} color={D.ink} />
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
            <TouchableOpacity key={mood || 'any'} style={[styles.filterChip, activeMood === mood && styles.filterChipMoodActive]} onPress={() => setActiveMood(mood)}>
              {activeMood === mood ? <Zap size={13} color={D.pink600} strokeWidth={2.4} /> : null}
              <Text style={[styles.filterChipText, activeMood === mood && styles.filterChipMoodText]}>{mood || 'Any Talk Now mood'}</Text>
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
                      colors={['rgba(26,17,25,0)', 'rgba(26,17,25,0.86)']}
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
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <TouchableOpacity
                  onPress={() => setReportingUser(selectedUser)}
                  style={styles.modalActionBtn}
                  activeOpacity={0.7}
                  accessibilityLabel="Report this profile"
                >
                  <Flag size={19} color={Colors.textMuted} />
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => handleBlockUser(selectedUser.id)}
                  style={styles.modalActionBtn}
                  activeOpacity={0.7}
                  accessibilityLabel="Block this profile"
                >
                  <UserX size={20} color={Colors.textMuted} />
                </TouchableOpacity>
              </View>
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

      {reportingUser ? (
        <ReportSheet
          visible={Boolean(reportingUser)}
          onClose={() => setReportingUser(null)}
          targetUserId={reportingUser.id}
          targetName={reportingUser.name}
        />
      ) : null}

      {/* Bottom Navigation */}
      <BottomNavBar />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: D.bg },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 16, paddingTop: Platform.OS === 'ios' ? 6 : 14, paddingBottom: 12,
  },
  headerSubtitle: { fontSize: 12.5, lineHeight: 16, color: D.muted, fontWeight: '500' },
  locationRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 1 },
  locationTitle: { ...T.screenTitle },
  locationCaret: { fontSize: 15, color: D.muted2, marginTop: 2 },
  settingsBtn: {
    width: 40, height: 40, borderRadius: R.pill, backgroundColor: D.surface,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth, borderColor: D.line, ...cardShadow,
  },
  filterSection: { paddingBottom: 8 },
  filterScroll: { paddingHorizontal: 16, gap: 8 },
  filterChip: {
    height: 32, paddingHorizontal: 16, borderRadius: R.pill, flexDirection: 'row', alignItems: 'center', gap: 5,
    backgroundColor: D.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: D.line,
  },
  filterChipActive: { backgroundColor: D.pink, borderColor: D.pink },
  filterChipMoodActive: { backgroundColor: D.pink50, borderColor: D.pink100 },
  filterChipText: { fontSize: 13, lineHeight: 16, fontWeight: '500', color: D.ink2 },
  filterChipTextActive: { color: '#FFFFFF', fontWeight: '600' },
  filterChipMoodText: { color: D.pink600, fontWeight: '600' },
  feedScroll: { flex: 1 },
  feedContent: { paddingHorizontal: 16, paddingTop: 8, gap: 16 },
  profileCard: { borderRadius: R.xl, overflow: 'hidden', backgroundColor: D.surface, ...photoShadow },
  cardImageContainer: { width: '100%', height: 460, position: 'relative', backgroundColor: D.pink50 },
  cardImage: { width: '100%', height: '100%' },
  cardImageFallback: { width: '100%', height: '100%', backgroundColor: D.pink50, alignItems: 'center', justifyContent: 'center' },
  cardTopRow: { position: 'absolute', top: 14, left: 14, right: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', zIndex: 2 },
  onlineBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 11, paddingVertical: 6,
    borderRadius: R.pill, backgroundColor: 'rgba(26,17,25,0.55)',
  },
  onlineDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: D.green },
  onlineText: { fontSize: 12.5, fontWeight: '600', color: '#FFFFFF' },
  distanceBadge: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: R.pill, backgroundColor: D.surface },
  distanceText: { fontSize: 12.5, fontWeight: '600', color: D.ink },
  cardInfoOverlay: { position: 'absolute', bottom: 0, left: 0, right: 0, paddingHorizontal: 18, paddingTop: 90, paddingBottom: 18 },
  nameRow: { flexDirection: 'row', alignItems: 'baseline' },
  userName: { ...T.display, color: '#FFFFFF' },
  userAge: { fontSize: 25, lineHeight: 30, fontWeight: '600', letterSpacing: -0.55, color: 'rgba(255,255,255,0.92)' },
  verifiedTick: { fontSize: 18, fontWeight: '700', color: '#FFFFFF' },
  userBio: { fontSize: 14, lineHeight: 20, color: 'rgba(255,255,255,0.9)', marginTop: 4 },
  vibesContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  vibeBadge: {
    paddingHorizontal: 12, paddingVertical: 5, borderRadius: R.pill,
    backgroundColor: 'rgba(255,255,255,0.18)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.32)',
  },
  vibeBadgeText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '500' },
  cardActionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 14, marginTop: 16, paddingHorizontal: 16 },
  passBtn: {
    width: 54, height: 54, borderRadius: R.pill, backgroundColor: D.surface,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth, borderColor: D.line, ...cardShadow,
  },
  heartBtn: { width: 72, height: 72, borderRadius: R.pill, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  talkNowBtn: {
    height: 54, minWidth: 104, paddingHorizontal: 26, borderRadius: R.pill, backgroundColor: D.surface,
    alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: D.pink100,
  },
  talkNowText: { color: D.pink600, fontWeight: '700', fontSize: 15.5 },
  centerContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  loadingText: { marginTop: 12, fontSize: 14, fontWeight: '400', color: D.muted },
  emptyContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  emptyIconCircle: { width: 72, height: 72, borderRadius: R.pill, backgroundColor: D.pink50, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  emptyTitle: { ...T.title, marginBottom: 8, textAlign: 'center' },
  emptySubtitle: { ...T.small, fontSize: 13.5, lineHeight: 20, textAlign: 'center', marginBottom: 24 },
  emptyActionBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: D.pink,
    paddingHorizontal: 22, paddingVertical: 13, borderRadius: R.pill,
  },
  emptyActionText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14.5 },
  modalContainer: { flex: 1, backgroundColor: D.bg },
  modalHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingVertical: 12, backgroundColor: D.surface,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: D.line,
  },
  modalCloseBtn: { padding: 6 },
  modalTitle: { ...T.headline, fontSize: 15 },
  modalActionBtn: { padding: 6 },
  modalScroll: { flex: 1 },
  modalScrollContent: { paddingBottom: 100 },
  galleryScroll: { width: width, height: 380 },
  galleryImage: { width: width, height: 380 },
  modalDetails: { padding: 20 },
  modalNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  modalName: { ...T.title },
  modalAge: { fontSize: 18, fontWeight: '500', color: D.muted },
  locationBadgeRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 6 },
  locationBadgeText: { ...T.small },
  sectionBox: { marginTop: 20 },
  sectionHeading: { ...T.eyebrow, marginBottom: 10 },
  bioBody: { ...T.body },
  intentsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  intentChip: {
    flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: D.pink50,
    paddingHorizontal: 12, paddingVertical: 7, borderRadius: R.pill,
  },
  intentChipText: { fontSize: 12.5, fontWeight: '600', color: D.pink600 },
  vibesGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  vibePill: {
    flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: D.pink50,
    paddingHorizontal: 12, paddingVertical: 7, borderRadius: R.pill,
  },
  vibePillText: { fontSize: 12.5, fontWeight: '600', color: D.pink600 },
  modalStickyActions: {
    position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: D.surface,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: D.line, flexDirection: 'row', padding: 16, gap: 12,
  },
  stickyTalkNowBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: D.pink, paddingVertical: 14, borderRadius: R.pill,
  },
  stickyChatBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: D.surface, borderWidth: 1.5, borderColor: D.pink100, paddingVertical: 14, borderRadius: R.pill,
  },
  stickyBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14.5 },
});
