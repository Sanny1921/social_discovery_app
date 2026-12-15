import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, StyleSheet, FlatList, KeyboardAvoidingView, Platform, TouchableOpacity, Modal, ScrollView, Alert } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text, TextInput } from '../../components/ui/AppText';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, Gradients } from '../../constants/theme';
import Avatar from '../../components/ui/Avatar';
import Button from '../../components/ui/Button';
import { ArrowLeft, Send, Plus, MoreVertical, MapPin, Calendar, Clock, X } from 'lucide-react-native';
import { connectSocket } from '../../services/socket';
import { type Message } from '../../types';
import { DEMO_MODE } from '../../config/demo';
import type { Socket } from 'socket.io-client';
import {
  fetchConversationMessages,
  saveMeetupInvite,
  fetchConversations,
  blockUser,
  updateMeetupInvite,
  type ChatMessage,
  type MeetupInvite,
  endMatchSession,
} from '../../services/chat';
import { fetchDiscoveryFeed } from '../../services/matching';
import VerifiedBadge from '../../components/ui/VerifiedBadge';

import { getUserCache } from '../../utils/storage';
import { safeBack, useSafeHardwareBack } from '../../utils/navigation';

const timeLabel = (date: string) => new Date(date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

export default function ChatRoomScreen() {
  const { id, topic, matchId } = useLocalSearchParams();
  const activeTopic = typeof topic === 'string' ? topic : 'Gaming';
  const routeId = typeof id === 'string' ? id : '';
  const initialMatchId = typeof matchId === 'string' ? matchId : '';
  return <ChatConversation key={JSON.stringify([routeId, initialMatchId])}
    routeId={routeId} initialMatchId={initialMatchId} activeTopic={activeTopic} />;
}

function ChatConversation({ routeId, initialMatchId, activeTopic }: {
  routeId: string; initialMatchId: string; activeTopic: string;
}) {
  const router = useRouter();
  useSafeHardwareBack(router, '/chats');
  const insets = useSafeAreaInsets();
  const activeMatch = useRef(initialMatchId);
  const me = useRef('');
  const peer = useRef('');
  const mounted = useRef(true);
  const generation = useRef(0);
  const [recipient, setRecipient] = useState<{ id: string; name: string; avatar?: string; verified?: boolean } | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputVal, setInputVal] = useState('');
  const [chatError, setChatError] = useState('');
  const socketRef = useRef<Socket | null>(null);
  const flatListRef = useRef<FlatList>(null);
  const busySends = useRef(new Set<string>());
  const [meetModalVisible, setMeetModalVisible] = useState(false);
  const [menuVisible, setMenuVisible] = useState(false);
  const [meetBusy, setMeetBusy] = useState(false);
  const meetLocked = useRef(false);
  const [meetPlace, setMeetPlace] = useState('');
  const [meetDate, setMeetDate] = useState('');
  const [meetTime, setMeetTime] = useState('');
  const [meetNote, setMeetNote] = useState('');
  const icebreakerText = `Hey! What do you enjoy most about ${activeTopic.toLowerCase()}?`;

  const mergeMessage = useCallback((incoming: Message) => {
    if (!mounted.current) return;
    setMessages((items) => {
      const related = (item: Message) => item.id === incoming.id ||
        (incoming.clientMessageId && item.clientMessageId === incoming.clientMessageId && item.sender === incoming.sender);
      const existing = items.find(related);
      if ((existing?.delivery === 'delivered' && incoming.delivery === 'sent') ||
          (existing?.isInvite && existing.inviteDetails?.status !== 'pending' && incoming.inviteDetails?.status === 'pending')) {
        return items;
      }
      return [...items.filter((item) => !related(item)), incoming]
        .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
    });
  }, []);
  const showMessage = useCallback((message: ChatMessage) => {
    const sentByMe = message.senderId === me.current;
    mergeMessage({
      id: message.id,
      sender: sentByMe ? 'me' : 'them',
      text: message.content,
      time: timeLabel(message.createdAt),
      createdAt: message.createdAt,
      clientMessageId: message.clientMessageId,
      delivery: sentByMe ? (message.deliveredAt ? 'delivered' : 'sent') : undefined,
    });
  }, [mergeMessage]);
  const showMeetup = useCallback((invite: MeetupInvite) => mergeMessage({
    id: invite.id, sender: invite.proposedBy === me.current ? 'me' : 'them', text: '',
    time: timeLabel(invite.createdAt), createdAt: invite.createdAt, isInvite: true,
    inviteDetails: {
      place: invite.place, date: invite.date, time: invite.time, note: invite.note ?? '',
      status: invite.status.toLowerCase() as NonNullable<Message['inviteDetails']>['status'],
    },
  }), [mergeMessage]);
  const markReceived = useCallback((message: ChatMessage) => {
    if (message.matchId && message.senderId !== me.current && !message.deliveredAt && socketRef.current?.connected) {
      socketRef.current.emit('chat:received', { matchId: message.matchId, messageId: message.id });
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    generation.current++;
    let cancelled = false;
    let serviceSocket: Socket | null = null;
    activeMatch.current = initialMatchId;
    peer.current = '';
    const refresh = async () => {
      const target = activeMatch.current;
      if (!target) return;
      try {
        const response = await fetchConversationMessages(target, 1, 100);
        if (cancelled || activeMatch.current !== target) return;
        response.messages.forEach((message) => { showMessage(message); markReceived(message); });
        response.meetups.forEach(showMeetup);
      } catch (error) {
        if (!cancelled) setChatError(error instanceof Error ? error.message : 'Could not load messages.');
      }
    };
    const onConnect = () => {
      if (activeMatch.current) serviceSocket?.emit('chat:join', { matchId: activeMatch.current });
      void refresh();
    };
    const onMessage = (message: ChatMessage) => {
      if (!message.matchId || cancelled) return;
      if (!activeMatch.current && peer.current && message.senderId === peer.current) activeMatch.current = message.matchId;
      if (activeMatch.current !== message.matchId) return;
      showMessage(message);
      markReceived(message);
    };
    const onMeetup = (invite: MeetupInvite) => {
      if (!cancelled && activeMatch.current === invite.matchId) showMeetup(invite);
    };
    const init = async () => {
      const cached = await getUserCache();
      if (cancelled) return;
      me.current = cached?.id || '';
      const conversations = await fetchConversations();
      if (cancelled) return;
      const existing = conversations.find((item) => item.id === initialMatchId || item.id === routeId || item.otherUser?.id === routeId);
      if (existing?.otherUser) {
        activeMatch.current = existing.matchId || existing.id;
        peer.current = existing.otherUser.id;
        setRecipient(existing.otherUser);
      } else {
        const found = (await fetchDiscoveryFeed(100)).find((user) => user.id === routeId);
        if (cancelled) return;
        if (found) {
          peer.current = found.id;
          setRecipient({ id: found.id, name: found.name, avatar: found.avatar, verified: found.verificationStatus === 'verified' });
        }
      }
      const socket = await connectSocket();
      if (cancelled) return;
      serviceSocket = socket;
      socketRef.current = socket;
      socket?.on('connect', onConnect);
      socket?.on('chat:receive_message', onMessage);
      socket?.on('chat:delivered', onMessage);
      socket?.on('chat:meetup', onMeetup);
      onConnect();
    };
    void init().catch(() => { if (!cancelled) setChatError('Could not open this conversation. Please try again.'); });
    return () => {
      cancelled = true;
      mounted.current = false;
      serviceSocket?.off('connect', onConnect);
      serviceSocket?.off('chat:receive_message', onMessage);
      serviceSocket?.off('chat:delivered', onMessage);
      serviceSocket?.off('chat:meetup', onMeetup);
      if (socketRef.current === serviceSocket) socketRef.current = null;
    };
  }, [initialMatchId, routeId, markReceived, showMeetup, showMessage]);

  useEffect(() => {
    const timer = setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 150);
    return () => clearTimeout(timer);
  }, [messages]);

  const send = (item: Message) => {
    const key = item.clientMessageId!;
    if (busySends.current.has(key)) return;
    setChatError('');
    const socket = socketRef.current;
    if (!socket?.connected) {
      mergeMessage({ ...item, delivery: 'failed' });
      return;
    }
    const activeGeneration = generation.current;
    busySends.current.add(key);
    mergeMessage({ ...item, delivery: 'pending' });
    socket.timeout(7500).emit('chat:send_message', {
      matchId: activeMatch.current || undefined,
      receiverId: peer.current,
      content: item.text,
      clientMessageId: key,
    }, (failure: unknown, ack?: { success: boolean; data?: ChatMessage; message?: string }) => {
      busySends.current.delete(key);
      if (!mounted.current || generation.current !== activeGeneration) return;
      if (failure || !ack?.success || !ack.data) {
        setMessages((items) => items.map((other) =>
          other.clientMessageId === key && other.delivery === 'pending' ? { ...other, delivery: 'failed' } : other));
        if (ack?.message) setChatError(ack.message);
        return;
      }
      activeMatch.current = ack.data.matchId || activeMatch.current;
      showMessage(ack.data);
    });
  };

  const handleSendMessage = (text: string) => {
    if (!text.trim() || !peer.current) return;
    const id = 'msg-' + Date.now() + '-' + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
    const now = new Date().toISOString();
    setInputVal('');
    const item: Message = { id, clientMessageId: id, sender: 'me', text: text.trim(), createdAt: now, time: timeLabel(now) };
    if (DEMO_MODE) mergeMessage(item); else send(item);
  };

  const handleSendInvite = async () => {
    if (meetLocked.current) return;
    if (!activeMatch.current) { setChatError('Send a message before proposing a meetup.'); return; }
    meetLocked.current = true;
    setMeetBusy(true);
    setChatError('');
    try {
      showMeetup(await saveMeetupInvite(activeMatch.current, { place: meetPlace, date: meetDate, time: meetTime, note: meetNote }));
      setMeetModalVisible(false);
      setMeetPlace(''); setMeetDate(''); setMeetTime(''); setMeetNote('');
    } catch (error) { setChatError(error instanceof Error ? error.message : 'Could not send invitation.'); }
    finally { meetLocked.current = false; setMeetBusy(false); }
  };
  const changeInvite = async (id: string, status: Exclude<MeetupInvite['status'], 'PENDING'>) => {
    if (meetLocked.current || !activeMatch.current) return;
    meetLocked.current = true;
    setMeetBusy(true);
    setChatError('');
    try { showMeetup(await updateMeetupInvite(activeMatch.current, id, status)); }
    catch (error) { setChatError(error instanceof Error ? error.message : 'Could not update invitation.'); }
    finally { meetLocked.current = false; setMeetBusy(false); }
  };
  const confirmAction = (action: 'block' | 'end') => {
    const label = action === 'block' ? 'Block user' : 'End chat';
    const run = async () => {
      try {
        if (action === 'block' && peer.current) await blockUser(peer.current);
        else if (action === 'end' && activeMatch.current) await endMatchSession(activeMatch.current);
        router.replace('/chats');
      } catch (error) { setChatError(error instanceof Error ? error.message : 'Could not update this conversation.'); }
    };
    setMenuVisible(false);
    if (Platform.OS === 'web') { if (window.confirm(label + '?')) void run(); }
    else Alert.alert(label, label + '?', [{ text: 'Cancel', style: 'cancel' },
      { text: label, style: 'destructive', onPress: run }]);
  };

  const renderMessageBubble = ({ item }: { item: Message }) => {
    const isMe = item.sender === 'me';
    
    if (item.isInvite && item.inviteDetails) {
      const details = item.inviteDetails;
      return (
        <View style={[styles.bubbleWrapper, isMe ? styles.myBubbleWrapper : styles.theirBubbleWrapper]}>
          <View style={styles.inviteCard}>
            <View style={styles.inviteCardHeader}>
              <Calendar size={15} color={Colors.pink} />
              <Text style={styles.inviteCardTitle}>Meetup invitation</Text>
            </View>
            
            <View style={styles.inviteDetailRow}>
              <MapPin size={13} color={Colors.textSecondary} />
              <Text style={styles.inviteDetailText}>{details.place}</Text>
            </View>
            <View style={styles.inviteDetailRow}>
              <Clock size={13} color={Colors.textSecondary} />
              <Text style={styles.inviteDetailText}>{details.date} · {details.time}</Text>
            </View>
            {details.note ? (
              <Text style={styles.inviteNote}>&quot;{details.note}&quot;</Text>
            ) : null}

            {details.status === 'pending' ? (
              isMe ? (
                <View>
                  <Text style={styles.statusPendingLabel}>Awaiting response</Text>
                  <TouchableOpacity disabled={meetBusy} onPress={() => changeInvite(item.id, 'CANCELLED')}><Text>Cancel invitation</Text></TouchableOpacity>
                </View>
              ) : (
                <View style={styles.inviteActions}>
                  <TouchableOpacity
                    disabled={meetBusy}
                    onPress={() => changeInvite(item.id, 'ACCEPTED')}
                    style={[styles.inviteActionBtn, styles.acceptBtn]}
                  >
                    <LinearGradient
                      colors={Gradients.brand}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={StyleSheet.absoluteFill}
                    />
                    <Text style={styles.acceptText}>Accept</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    disabled={meetBusy}
                    onPress={() => changeInvite(item.id, 'DECLINED')}
                    style={[styles.inviteActionBtn, styles.declineBtn]}
                  >
                    <Text style={styles.declineText}>Decline</Text>
                  </TouchableOpacity>
                </View>
              )
            ) : (
              <View style={[styles.inviteStatusBadge, details.status === 'accepted' ? styles.statusAccepted : styles.statusDeclined]}>
                <Text style={[styles.inviteStatusBadgeText, details.status === 'accepted' ? styles.statusAcceptedText : styles.statusDeclinedText]}>
                  {details.status === 'accepted' ? '✓ Invitation Accepted' : details.status === 'cancelled' ? 'Invitation Cancelled' : '✗ Invitation Declined'}
                </Text>
              </View>
            )}
          </View>
        </View>
      );
    }

    return (
      <View style={[styles.bubbleWrapper, isMe ? styles.myBubbleWrapper : styles.theirBubbleWrapper]}>
        <View
          style={[
            styles.bubble,
            isMe ? styles.myBubble : styles.theirBubble,
          ]}
        >
          {isMe && (
            <LinearGradient
              colors={Gradients.brand}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
          )}
          <Text style={[styles.bubbleText, isMe ? styles.myBubbleText : styles.theirBubbleText]}>
            {item.text}
          </Text>
          <Text style={[styles.timeText, isMe ? styles.myTimeText : styles.theirTimeText]}>
            {item.time}{isMe && item.delivery ? ' · ' + item.delivery : ''}
          </Text>
          {item.delivery === 'failed' ? <TouchableOpacity onPress={() => send(item)}><Text style={styles.myTimeText}>Retry send</Text></TouchableOpacity> : null}
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => safeBack(router, '/chats')} style={styles.backBtn}>
          <ArrowLeft size={22} color={Colors.darkPink} />
        </TouchableOpacity>
        
        {recipient && (
          <View style={styles.headerInfo}>
            <Avatar source={recipient.avatar} size={40} />
            <View style={styles.headerNameWrapper}>
              <View style={styles.headerNameRow}>
                <Text style={styles.headerName}>{recipient.name}</Text>
                {recipient.verified && <VerifiedBadge size={13} />}
              </View>

            </View>
          </View>
        )}
        
        <TouchableOpacity onPress={() => setMenuVisible(true)} style={styles.menuBtn}>
          <MoreVertical size={20} color={Colors.text} />
        </TouchableOpacity>
      </View>

      {/* Shared Topic Banner */}
      <View style={styles.sharedTopicBanner}>
        <Text style={styles.sharedTopicText}>
          <Text style={styles.bannerHighlight}>Icebreaker:</Text> You both love {String(activeTopic).toLowerCase()}. Ask what their favourite {String(activeTopic).toLowerCase()} spot is.
        </Text>
      </View>

      {/* Message List */}
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
        style={styles.chatContainer}
      >
        <FlatList
          ref={flatListRef}
          data={messages}
          keyExtractor={(item) => item.id}
          renderItem={renderMessageBubble}
          contentContainerStyle={styles.listContent}
        />

        {/* Icebreaker suggest system */}
        {messages.length === 0 && (
          <View style={styles.icebreakerContainer}>
            <Text style={styles.icebreakerLabel}>💡 SUGGESTED ICEBREAKER</Text>
            <TouchableOpacity
              onPress={() => setInputVal(icebreakerText)}
              activeOpacity={0.8}
              style={styles.icebreakerBtn}
            >
              <Text style={styles.icebreakerText}>{icebreakerText}</Text>
            </TouchableOpacity>
          </View>
        )}

        {chatError ? <Text accessibilityRole="alert" style={{ paddingHorizontal: 18 }}>{chatError}</Text> : null}

        {/* Input area */}
        <View style={[styles.inputArea, { paddingBottom: Math.max(12, insets.bottom) }]}>
          <TouchableOpacity
            onPress={() => { setChatError(''); setMeetModalVisible(true); }}
            disabled={!recipient || DEMO_MODE}
            style={styles.plusBtn}
          >
            <Plus size={20} color={Colors.pink} strokeWidth={2.5} />
          </TouchableOpacity>
          
          <View style={styles.textInputWrapper}>
            <TextInput
              placeholder="Type a message..."
              placeholderTextColor={Colors.textMuted}
              value={inputVal}
              onChangeText={setInputVal}
              style={styles.chatInput}
              maxLength={2000}
              multiline
            />
          </View>

          <TouchableOpacity
            onPress={() => handleSendMessage(inputVal)}
            accessibilityRole="button"
            accessibilityLabel="Send message"
            disabled={!inputVal.trim() || !recipient}
            style={[styles.sendBtn, !inputVal.trim() && styles.sendBtnDisabled]}
          >
            {!!inputVal.trim() && (
              <LinearGradient
                colors={Gradients.brand}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
            )}
            <View style={{ zIndex: 2 }}>
              <Send size={18} color={Colors.white} fill={Colors.white} />
            </View>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      <Modal transparent animationType="fade" visible={menuVisible} onRequestClose={() => setMenuVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Button title="Propose Meetup" disabled={DEMO_MODE || !recipient} onPress={() => { setMenuVisible(false); setChatError(''); setMeetModalVisible(true); }} />
            <Button title="End Chat" disabled={DEMO_MODE} onPress={() => confirmAction('end')} />
            <Button title="Block User" disabled={DEMO_MODE || !recipient} onPress={() => confirmAction('block')} />
            <Button title="Cancel" onPress={() => setMenuVisible(false)} />
          </View>
        </View>
      </Modal>

      {/* Plan Meetup Modal */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={meetModalVisible}
        onRequestClose={() => setMeetModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Plan a Meetup</Text>
              <TouchableOpacity onPress={() => setMeetModalVisible(false)}>
                <X size={24} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody}>
              {/* Place select */}
              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>WHERE</Text>
                <View style={styles.formInputWrapper}>
                  <MapPin size={18} color={Colors.pink} />
                  <TextInput
                    value={meetPlace}
                    placeholder="Public meeting place"
                    onChangeText={setMeetPlace}
                    style={styles.formInput}
                  />
                </View>
              </View>

              {/* Date select */}
              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>DATE</Text>
                <View style={styles.formInputWrapper}>
                  <Calendar size={18} color={Colors.pink} />
                  <TextInput
                    value={meetDate}
                    placeholder="YYYY-MM-DD"
                    onChangeText={setMeetDate}
                    style={styles.formInput}
                  />
                </View>
              </View>

              {/* Time select */}
              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>TIME</Text>
                <View style={styles.formInputWrapper}>
                  <Clock size={18} color={Colors.pink} />
                  <TextInput
                    value={meetTime}
                    placeholder="HH:MM (24-hour local time)"
                    onChangeText={setMeetTime}
                    style={styles.formInput}
                  />
                </View>
              </View>

              {/* Notes input */}
              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>NOTE (OPTIONAL)</Text>
                <View style={styles.formInputWrapper}>
                  <TextInput
                    value={meetNote}
                    onChangeText={setMeetNote}
                    placeholder="E.g. Let's grab coffee!"
                    placeholderTextColor={Colors.textMuted}
                    style={[styles.formInput, { paddingLeft: 0 }]}
                  />
                </View>
              </View>
            </ScrollView>

            {chatError ? <Text accessibilityRole="alert">{chatError}</Text> : null}
            <Button
              onPress={handleSendInvite}
              loading={meetBusy}
              disabled={meetBusy}
              title="Send meetup invitation"
              style={styles.modalSubmitBtn}
            />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    height: 68,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    backgroundColor: Colors.white,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  backBtn: {
    padding: 8,
  },
  headerInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 4,
    gap: 10,
  },
  headerNameWrapper: {
    justifyContent: 'center',
  },
  headerNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  headerName: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.text,
  },
  headerStatus: {
    fontSize: 12,
    color: Colors.textSecondary,
    fontWeight: '600',
    marginTop: 1,
  },
  headerStatusOnline: {
    color: Colors.success,
  },
  menuBtn: {
    padding: 8,
  },
  sharedTopicBanner: {
    marginTop: 12,
    marginHorizontal: 16,
    paddingVertical: 12,
    paddingHorizontal: 16,
    backgroundColor: '#FFDCE8',
    borderRadius: 18,
    alignItems: 'flex-start',
  },
  sharedTopicText: {
    fontSize: 14,
    fontWeight: '500',
    color: Colors.darkPink,
    lineHeight: 20,
  },
  bannerHighlight: {
    color: Colors.pink,
    fontWeight: '800',
  },
  chatContainer: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingVertical: 20,
    gap: 12,
  },
  bubbleWrapper: {
    flexDirection: 'row',
    width: '100%',
    marginVertical: 2,
  },
  myBubbleWrapper: {
    justifyContent: 'flex-end',
  },
  theirBubbleWrapper: {
    justifyContent: 'flex-start',
  },
  bubble: {
    maxWidth: '78%',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 22,
    overflow: 'hidden',
  },
  myBubble: {
    borderBottomRightRadius: 8,
  },
  theirBubble: {
    backgroundColor: Colors.white,
    borderBottomLeftRadius: 8,
  },
  bubbleText: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '500',
  },
  myBubbleText: {
    color: Colors.white,
  },
  theirBubbleText: {
    color: Colors.text,
  },
  timeText: {
    fontSize: 10,
    alignSelf: 'flex-end',
    marginTop: 4,
  },
  myTimeText: {
    color: 'rgba(255, 255, 255, 0.7)',
  },
  theirTimeText: {
    color: Colors.textMuted,
  },
  icebreakerContainer: {
    paddingHorizontal: 20,
    marginVertical: 12,
    alignItems: 'center',
  },
  icebreakerLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.textSecondary,
    letterSpacing: 1,
    marginBottom: 8,
  },
  icebreakerBtn: {
    backgroundColor: Colors.veryLightPink,
    borderWidth: 1.5,
    borderColor: Colors.lightPink,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
    width: '100%',
  },
  icebreakerText: {
    color: Colors.pink,
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 18,
  },
  inputArea: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: Colors.background,
  },
  plusBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: Colors.white,
    borderWidth: 1.5,
    borderColor: Colors.border,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  textInputWrapper: {
    flex: 1,
    backgroundColor: Colors.white,
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderRadius: 24,
    height: 46,
    paddingHorizontal: 18,
    justifyContent: 'center',
    marginRight: 10,
  },
  chatInput: {
    color: Colors.text,
    fontSize: 14,
    fontWeight: '500',
    paddingVertical: 0,
    paddingTop: Platform.OS === 'ios' ? 10 : 0,
    textAlignVertical: 'center',
  },
  sendBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: Colors.pink,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  sendBtnDisabled: {
    backgroundColor: Colors.border,
  },
  inviteCard: {
    backgroundColor: Colors.white,
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderRadius: 24,
    padding: 18,
    width: 270,
  },
  inviteCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  inviteCardTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.darkPink,
  },
  inviteDetailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  inviteDetailText: {
    fontSize: 13,
    color: Colors.textSecondary,
    fontWeight: '600',
  },
  inviteNote: {
    fontSize: 12,
    color: Colors.textSecondary,
    fontStyle: 'italic',
    marginTop: 8,
    lineHeight: 16,
  },
  inviteActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  inviteActionBtn: {
    flex: 1,
    height: 42,
    borderRadius: 21,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  declineBtn: {
    backgroundColor: Colors.white,
    borderWidth: 1.5,
    borderColor: Colors.border,
  },
  declineText: {
    color: Colors.darkPink,
    fontSize: 14,
    fontWeight: '700',
  },
  acceptBtn: {
    backgroundColor: Colors.pink,
  },
  acceptText: {
    color: Colors.white,
    fontSize: 14,
    fontWeight: '700',
  },
  statusPendingLabel: {
    fontSize: 12,
    color: Colors.textMuted,
    fontWeight: '700',
    marginTop: 14,
    textAlign: 'center',
  },
  inviteStatusBadge: {
    paddingVertical: 6,
    borderRadius: 8,
    marginTop: 14,
    alignItems: 'center',
  },
  statusAccepted: {
    backgroundColor: Colors.successLight,
  },
  statusAcceptedText: {
    color: Colors.success,
  },
  statusDeclined: {
    backgroundColor: Colors.veryLightPink,
  },
  statusDeclinedText: {
    color: Colors.textSecondary,
  },
  inviteStatusBadgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: Colors.white,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: Platform.OS === 'ios' ? 40 : 24,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: Colors.text,
  },
  modalBody: {
    maxHeight: 280,
  },
  formGroup: {
    marginBottom: 16,
  },
  formLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.textSecondary,
    letterSpacing: 1,
    marginBottom: 6,
  },
  formInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.veryLightPink,
    borderWidth: 1.5,
    borderColor: Colors.lightPink,
    borderRadius: 14,
    height: 48,
    paddingHorizontal: 12,
    gap: 8,
  },
  formInput: {
    flex: 1,
    color: Colors.text,
    fontSize: 14,
    fontWeight: '600',
    height: '100%',
  },
  modalSubmitBtn: {
    marginTop: 10,
  },
});
