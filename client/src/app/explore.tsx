import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  RefreshControl,
  Dimensions,
  Modal,
  Platform,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Colors } from '../constants/theme';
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
} from 'lucide-react-native';
import { fetchDiscoveryFeed } from '../services/matching';
import { User } from '../data/mockData';
import { blockMatchParticipant } from '../services/chat';

const { width } = Dimensions.get('window');

const FILTER_TABS = ['All', 'Dating', 'Friendship', 'Someone to Talk To'];

export default function DiscoverScreen() {
  const router = useRouter();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeFilter, setActiveFilter] = useState('All');
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [detailModalVisible, setDetailModalVisible] = useState(false);

  const loadFeed = useCallback(async () => {
    try {
      const feed = await fetchDiscoveryFeed(30);
      setUsers(feed);
    } catch (error) {
      console.warn('[DiscoverScreen] Failed to load discovery feed:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchDiscoveryFeed(30)
      .then((feed) => {
        if (active) setUsers(feed);
      })
      .catch((error) => {
        console.warn('[DiscoverScreen] Failed to load discovery feed:', error);
      })
      .finally(() => {
        if (active) {
          setLoading(false);
          setRefreshing(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const handleRefresh = () => {
    setRefreshing(true);
    loadFeed();
  };

  const filteredUsers = users.filter((u) => {
    if (activeFilter === 'All') return true;
    const intents = u.connectionIntents || [u.intent].filter(Boolean);
    return intents.some((i) => (i || '').toLowerCase().includes(activeFilter.toLowerCase()));
  });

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

  const handleBlockUser = (userId: string) => {
    Alert.alert(
      'Block User',
      'Are you sure you want to block this user? You will no longer see them in discovery or chat.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Block',
          style: 'destructive',
          onPress: async () => {
            await blockMatchParticipant(`block-${userId}`);
            setUsers((prev) => prev.filter((u) => u.id !== userId));
            setDetailModalVisible(false);
            Alert.alert('Blocked', 'User has been blocked.');
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <View>
          <View style={styles.brandRow}>
            <Text style={styles.brandVibe}>Vibe</Text>
            <Text style={styles.brandMatch}>Match</Text>
            <View style={styles.liveIndicator}>
              <View style={styles.liveDot} />
              <Text style={styles.liveText}>Nearby</Text>
            </View>
          </View>
          <Text style={styles.headerSubtitle}>Discover compatible people nearby</Text>
        </View>

        <TouchableOpacity
          style={styles.radarQuickBtn}
          onPress={() => router.push('/talk-now')}
          activeOpacity={0.8}
        >
          <Zap size={18} color={Colors.white} fill={Colors.white} />
          <Text style={styles.radarQuickText}>Talk Now</Text>
        </TouchableOpacity>
      </View>

      {/* Filter Tabs */}
      <View style={styles.filterSection}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterScroll}>
          {FILTER_TABS.map((tab) => {
            const isActive = activeFilter === tab;
            return (
              <TouchableOpacity
                key={tab}
                style={[styles.filterChip, isActive && styles.filterChipActive]}
                onPress={() => setActiveFilter(tab)}
                activeOpacity={0.7}
              >
                <Text style={[styles.filterChipText, isActive && styles.filterChipTextActive]}>{tab}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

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
          <Text style={styles.emptyTitle}>No nearby profiles yet</Text>
          <Text style={styles.emptySubtitle}>
            Be the first to connect in your area or jump into Talk Now to pair with someone available right now!
          </Text>
          <TouchableOpacity
            style={styles.emptyActionBtn}
            onPress={() => router.push('/talk-now')}
            activeOpacity={0.8}
          >
            <Zap size={20} color={Colors.white} fill={Colors.white} />
            <Text style={styles.emptyActionText}>Start Talk Now</Text>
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
            const distanceLabel = user.distance || '0.8 km away';

            return (
              <TouchableOpacity
                key={user.id}
                style={styles.profileCard}
                activeOpacity={0.92}
                onPress={() => handleOpenProfile(user)}
              >
                {/* Hero Photo */}
                <View style={styles.cardImageContainer}>
                  {displayPhoto ? (
                    <Image source={{ uri: displayPhoto }} style={styles.cardImage} resizeMode="cover" />
                  ) : (
                    <View style={styles.cardImageFallback}>
                      <Text style={styles.fallbackInitials}>{user.name.charAt(0)}</Text>
                    </View>
                  )}

                  {/* Top Badges */}
                  <View style={styles.cardTopRow}>
                    <View style={styles.distanceBadge}>
                      <MapPin size={12} color={Colors.white} />
                      <Text style={styles.distanceText}>{distanceLabel}</Text>
                    </View>
                    {user.verificationStatus === 'verified' && <VerifiedBadge size={16} />}
                  </View>

                  {/* Gradient Overlay & Name */}
                  <View style={styles.cardInfoOverlay}>
                    <View style={styles.nameRow}>
                      <Text style={styles.userName}>{user.name}</Text>
                      {user.age > 0 && <Text style={styles.userAge}>, {user.age}</Text>}
                    </View>

                    {user.bio ? (
                      <Text style={styles.userBio} numberOfLines={2}>
                        {user.bio}
                      </Text>
                    ) : null}

                    {/* Vibe Chips */}
                    <View style={styles.vibesContainer}>
                      {(user.vibes || []).slice(0, 3).map((vibe, idx) => (
                        <View key={idx} style={styles.vibeBadge}>
                          <Text style={styles.vibeBadgeText}>#{vibe}</Text>
                        </View>
                      ))}
                    </View>

                    {/* Action Row */}
                    <View style={styles.cardActionRow}>
                      <TouchableOpacity
                        style={styles.talkNowBtn}
                        onPress={(e) => {
                          e.stopPropagation();
                          handleStartTalkNow(primaryVibe);
                        }}
                        activeOpacity={0.8}
                      >
                        <Zap size={16} color={Colors.white} fill={Colors.white} />
                        <Text style={styles.talkNowText}>Talk Now</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.chatIconBtn}
                        onPress={(e) => {
                          e.stopPropagation();
                          handleDirectChat(user);
                        }}
                        activeOpacity={0.7}
                      >
                        <MessageCircle size={20} color={Colors.pink} />
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              </TouchableOpacity>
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
                  <Image key={idx} source={{ uri: photoUrl }} style={styles.galleryImage} resizeMode="cover" />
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
                    {selectedUser.distance || 'Nearby'} • {selectedUser.location || 'Bangalore, India'}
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
    paddingHorizontal: 20,
    paddingTop: Platform.OS === 'ios' ? 12 : 24,
    paddingBottom: 12,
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
    backgroundColor: '#FEF2F4',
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
    fontSize: 13,
    color: Colors.textSecondary,
    marginTop: 2,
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
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    paddingBottom: 10,
  },
  filterScroll: {
    paddingHorizontal: 20,
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  filterChipActive: {
    backgroundColor: Colors.pink,
    borderColor: Colors.pink,
  },
  filterChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  filterChipTextActive: {
    color: Colors.white,
  },
  feedScroll: {
    flex: 1,
  },
  feedContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
    gap: 20,
  },
  profileCard: {
    borderRadius: 24,
    overflow: 'hidden',
    backgroundColor: Colors.white,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 5,
  },
  cardImageContainer: {
    width: '100%',
    height: 420,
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
    backgroundColor: 'rgba(0,0,0,0.55)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    gap: 4,
  },
  distanceText: {
    color: Colors.white,
    fontSize: 12,
    fontWeight: '600',
  },
  cardInfoOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(0,0,0,0.7)',
    padding: 16,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  userName: {
    fontSize: 22,
    fontWeight: '800',
    color: Colors.white,
  },
  userAge: {
    fontSize: 20,
    fontWeight: '600',
    color: Colors.white,
  },
  userBio: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.85)',
    marginTop: 4,
    lineHeight: 18,
  },
  vibesContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
  },
  vibeBadge: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  vibeBadgeText: {
    color: Colors.white,
    fontSize: 11,
    fontWeight: '600',
  },
  cardActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 14,
  },
  talkNowBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.pink,
    paddingVertical: 10,
    borderRadius: 14,
    gap: 6,
  },
  talkNowText: {
    color: Colors.white,
    fontWeight: '700',
    fontSize: 14,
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
    backgroundColor: '#FEF2F4',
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
    backgroundColor: '#FEF2F4',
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
