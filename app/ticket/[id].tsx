import { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import {
  StyleSheet, Text, View, ScrollView, Pressable, Platform,
  TextInput, ActivityIndicator, KeyboardAvoidingView, Alert, RefreshControl,
  Animated,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useTheme } from '@/contexts/ThemeContext';
import { useAuth } from '@/contexts/AuthContext';
import { ThemeColors } from '@/constants/colors';
import { getApiUrl, apiRequest } from '@/lib/query-client';
import { fetch } from 'expo/fetch';

const CATEGORY_LABELS: Record<string, string> = {
  order_issue: 'Problema ordine',
  product_question: 'Domanda prodotto',
  shipping: 'Spedizione',
  returns: 'Reso',
  other: 'Altro',
};

const STATUS_CONFIG: Record<string, { label: string; color: string }> = {
  open: { label: 'Aperto', color: '#EE3124' },
  in_progress: { label: 'In lavorazione', color: '#FF9500' },
  waiting_for_customer: { label: 'In attesa di risposta', color: '#3B82F6' },
  closed: { label: 'Chiuso', color: '#34C759' },
};

function formatTime(dateString: string) {
  const d = new Date(dateString);
  return d.toLocaleDateString('it-IT', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

function TypingBubble() {
  const dot1 = useRef(new Animated.Value(0.3)).current;
  const dot2 = useRef(new Animated.Value(0.3)).current;
  const dot3 = useRef(new Animated.Value(0.3)).current;

  useEffect(() => {
    const anim = Animated.loop(
      Animated.stagger(200, [
        Animated.sequence([
          Animated.timing(dot1, { toValue: 1, duration: 300, useNativeDriver: true }),
          Animated.timing(dot1, { toValue: 0.3, duration: 300, useNativeDriver: true }),
        ]),
        Animated.sequence([
          Animated.timing(dot2, { toValue: 1, duration: 300, useNativeDriver: true }),
          Animated.timing(dot2, { toValue: 0.3, duration: 300, useNativeDriver: true }),
        ]),
        Animated.sequence([
          Animated.timing(dot3, { toValue: 1, duration: 300, useNativeDriver: true }),
          Animated.timing(dot3, { toValue: 0.3, duration: 300, useNativeDriver: true }),
        ]),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, []);

  return (
    <View style={typingStyles.wrapper}>
      <View style={typingStyles.avatar}>
        <Ionicons name="sparkles" size={14} color="#fff" />
      </View>
      <View style={typingStyles.bubble}>
        <View style={typingStyles.badgeRow}>
          <View style={typingStyles.badge}>
            <Ionicons name="sparkles" size={10} color="#fff" />
            <Text style={typingStyles.badgeText}>Assistente AI</Text>
          </View>
        </View>
        <View style={typingStyles.dotsRow}>
          <Animated.View style={[typingStyles.dot, { opacity: dot1 }]} />
          <Animated.View style={[typingStyles.dot, { opacity: dot2 }]} />
          <Animated.View style={[typingStyles.dot, { opacity: dot3 }]} />
        </View>
        <Text style={typingStyles.label}>sta scrivendo...</Text>
      </View>
    </View>
  );
}

const typingStyles = StyleSheet.create({
  wrapper: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    alignSelf: 'flex-start',
    maxWidth: '85%',
  },
  avatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#6C5CE7',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  bubble: {
    backgroundColor: '#6C5CE7',
    borderRadius: 16,
    borderBottomLeftRadius: 4,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 6,
  },
  badgeRow: { flexDirection: 'row' },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  badgeText: {
    fontSize: 10,
    fontFamily: 'Inter_700Bold',
    color: '#fff',
  },
  dotsRow: {
    flexDirection: 'row',
    gap: 5,
    alignItems: 'center',
    paddingVertical: 2,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#fff',
  },
  label: {
    fontSize: 11,
    fontFamily: 'Inter_400Regular',
    color: 'rgba(255,255,255,0.7)',
  },
});

export default function TicketDetailScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const topPadding = Platform.OS === 'web' ? 67 : insets.top;
  const { id, awaitingAI: awaitingAIParam } = useLocalSearchParams<{ id: string; awaitingAI?: string }>();
  const { customer, isLoggedIn } = useAuth();
  const scrollRef = useRef<ScrollView>(null);
  const queryClient = useQueryClient();

  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [awaitingAI, setAwaitingAI] = useState(awaitingAIParam === '1');
  const [closingTicket, setClosingTicket] = useState(false);

  const aiMsgCountRef = useRef(0);
  const awaitingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (awaitingAIParam === '1') {
      awaitingTimeoutRef.current = setTimeout(() => setAwaitingAI(false), 90000);
    }
    return () => {
      if (awaitingTimeoutRef.current) clearTimeout(awaitingTimeoutRef.current);
    };
  }, []);

  const queryKey = ['/api/tickets', id];
  const { data: ticket, isLoading, refetch } = useQuery<any>({
    queryKey,
    queryFn: async () => {
      const params = new URLSearchParams();
      if (isLoggedIn && customer) {
        params.set('customer_id', String(customer.id));
      }
      const baseUrl = getApiUrl();
      const url = new URL(`/api/tickets/${id}?${params}`, baseUrl);
      const res = await fetch(url.toString(), { credentials: 'include' });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Errore caricamento');
      }
      return res.json();
    },
    refetchInterval: awaitingAI ? 2000 : 10000,
  });

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  }, [refetch]);

  useEffect(() => {
    if (ticket?.messages?.length) {
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: false }), 200);
    }
  }, [ticket?.messages?.length]);

  useEffect(() => {
    if (!ticket?.messages) return;
    const aiCount = (ticket.messages as any[]).filter(
      (m: any) => m.sender_type === 'ai' || m.sender_type === 'admin'
    ).length;
    if (awaitingAI && aiCount > aiMsgCountRef.current) {
      setAwaitingAI(false);
      if (awaitingTimeoutRef.current) clearTimeout(awaitingTimeoutRef.current);
    }
    aiMsgCountRef.current = aiCount;
  }, [ticket?.messages]);

  useEffect(() => {
    if (awaitingAI) {
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
    } else {
      if (awaitingTimeoutRef.current) {
        clearTimeout(awaitingTimeoutRef.current);
        awaitingTimeoutRef.current = null;
      }
    }
  }, [awaitingAI]);

  async function handleCloseTicket() {
    setClosingTicket(true);
    try {
      const body: any = {};
      if (isLoggedIn && customer) body.customer_id = customer.id;
      else if (ticket?.customer_email) body.email = ticket.customer_email;
      const res = await apiRequest('POST', `/api/tickets/${id}/close`, body);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Errore chiusura');
      await queryClient.invalidateQueries({ queryKey });
    } catch (e: any) {
      Alert.alert('Errore', e.message);
    } finally {
      setClosingTicket(false);
    }
  }

  async function handleDismissClose() {
    try {
      const body: any = {};
      if (isLoggedIn && customer) body.customer_id = customer.id;
      else if (ticket?.customer_email) body.email = ticket.customer_email;
      await apiRequest('POST', `/api/tickets/${id}/dismiss-close`, body);
      await queryClient.invalidateQueries({ queryKey });
    } catch {}
  }

  async function sendReply() {
    if (!replyText.trim()) return;
    setSending(true);
    try {
      const body: any = {
        message: replyText.trim(),
        sender_name: isLoggedIn && customer
          ? `${customer.first_name} ${customer.last_name}`.trim()
          : ticket?.customer_name,
      };
      if (isLoggedIn && customer) body.customer_id = customer.id;
      else if (ticket?.customer_email) body.email = ticket.customer_email;

      const res = await apiRequest('POST', `/api/tickets/${id}/messages`, body);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Errore invio');

      setReplyText('');
      await queryClient.invalidateQueries({ queryKey });

      const currentAiCount = (ticket?.messages as any[] || []).filter(
        (m: any) => m.sender_type === 'ai' || m.sender_type === 'admin'
      ).length;
      aiMsgCountRef.current = currentAiCount;
      setAwaitingAI(true);

      if (awaitingTimeoutRef.current) clearTimeout(awaitingTimeoutRef.current);
      awaitingTimeoutRef.current = setTimeout(() => setAwaitingAI(false), 90000);

      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 300);
    } catch (e: any) {
      Alert.alert('Errore', e.message);
    } finally {
      setSending(false);
    }
  }

  if (isLoading) {
    return (
      <View style={styles.container}>
        <View style={[styles.header, { paddingTop: topPadding + 4 }]}>
          <Pressable style={styles.backBtn} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={22} color={colors.text} />
          </Pressable>
          <Text style={styles.headerTitle}>Ticket #{id}</Text>
          <View style={{ width: 40 }} />
        </View>
        <View style={styles.loadingContainer}>
          <ActivityIndicator color={colors.accent} size="large" />
        </View>
      </View>
    );
  }

  if (!ticket) {
    return (
      <View style={styles.container}>
        <View style={[styles.header, { paddingTop: topPadding + 4 }]}>
          <Pressable style={styles.backBtn} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={22} color={colors.text} />
          </Pressable>
          <Text style={styles.headerTitle}>Ticket #{id}</Text>
          <View style={{ width: 40 }} />
        </View>
        <View style={styles.loadingContainer}>
          <Text style={{ color: colors.textSecondary }}>Ticket non trovato</Text>
        </View>
      </View>
    );
  }

  const statusCfg = STATUS_CONFIG[ticket.status] || STATUS_CONFIG.open;
  const isClosed = ticket.status === 'closed';

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={0}
    >
      <View style={[styles.header, { paddingTop: topPadding + 4 }]}>
        <Pressable style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </Pressable>
        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle} numberOfLines={1}>#{ticket.id} — {ticket.subject}</Text>
          <View style={styles.statusRow}>
            <View style={[styles.statusDot, { backgroundColor: statusCfg.color }]} />
            <Text style={[styles.statusLabel, { color: statusCfg.color }]}>{statusCfg.label}</Text>
            <Text style={styles.categoryLabel}>· {CATEGORY_LABELS[ticket.category] || ticket.category}</Text>
          </View>
        </View>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        ref={scrollRef}
        style={styles.messagesScroll}
        contentContainerStyle={{ paddingVertical: 16, paddingHorizontal: 16, gap: 12 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />
        }
      >
        {ticket.order_id && (
          <Pressable
            style={styles.orderRefCard}
            onPress={() => router.push({ pathname: '/order-detail', params: { id: String(ticket.order_id) } } as any)}
          >
            <View style={styles.orderRefIcon}>
              <Ionicons name="bag-handle-outline" size={16} color={colors.accent} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.orderRefLabel}>Ordine collegato</Text>
              <Text style={styles.orderRefId}>#{ticket.order_number || ticket.order_id}</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
          </Pressable>
        )}

        {(ticket.messages || []).map((msg: any) => {
          const isAdmin = msg.sender_type === 'admin';
          const isAI = msg.sender_type === 'ai';
          const isLeft = isAdmin || isAI;
          return (
            <View key={msg.id} style={[styles.messageWrapper, isLeft ? styles.messageWrapperLeft : styles.messageWrapperRight]}>
              {isLeft && (
                <View style={[styles.adminAvatar, isAI && styles.aiAvatar]}>
                  <Ionicons name={isAI ? 'sparkles' : 'headset'} size={14} color="#fff" />
                </View>
              )}
              <View style={[styles.messageBubble, isAI ? styles.bubbleAI : (isAdmin ? styles.bubbleAdmin : styles.bubbleUser)]}>
                {isAI && (
                  <View style={styles.aiBadgeRow}>
                    <View style={styles.aiBadge}>
                      <Ionicons name="sparkles" size={10} color="#fff" />
                      <Text style={styles.aiBadgeText}>Assistente AI</Text>
                    </View>
                  </View>
                )}
                {isAdmin && !isAI && (
                  <Text style={styles.senderName}>HDGaming Support</Text>
                )}
                <Text style={[styles.messageText, isLeft ? (isAI ? styles.messageTextAI : styles.messageTextAdmin) : styles.messageTextUser]}>
                  {msg.message}
                </Text>
                <Text style={[styles.messageTime, isLeft ? { color: isAI ? 'rgba(255,255,255,0.6)' : colors.textTertiary } : { color: 'rgba(255,255,255,0.6)' }]}>
                  {formatTime(msg.created_at)}
                </Text>
              </View>
            </View>
          );
        })}

        {awaitingAI && !isClosed && <TypingBubble />}

        {ticket.ai_close_suggested && !isClosed && !awaitingAI && (
          <View style={styles.closeSuggestionBanner}>
            <View style={styles.closeSuggestionTop}>
              <View style={styles.closeSuggestionIcon}>
                <Ionicons name="sparkles" size={16} color="#6C5CE7" />
              </View>
              <Text style={styles.closeSuggestionTitle}>Problema risolto?</Text>
            </View>
            <Text style={styles.closeSuggestionText}>
              L'assistente ritiene che il problema sia stato risolto. Vuoi chiudere questo ticket?
            </Text>
            <View style={styles.closeSuggestionActions}>
              <Pressable
                style={[styles.closeSuggestionBtn, styles.closeSuggestionBtnConfirm, closingTicket && { opacity: 0.6 }]}
                onPress={handleCloseTicket}
                disabled={closingTicket}
              >
                {closingTicket
                  ? <ActivityIndicator color="#fff" size="small" />
                  : <Text style={styles.closeSuggestionBtnConfirmText}>Chiudi ticket</Text>
                }
              </Pressable>
              <Pressable style={styles.closeSuggestionBtnDismiss} onPress={handleDismissClose}>
                <Text style={styles.closeSuggestionBtnDismissText}>No, continua</Text>
              </Pressable>
            </View>
          </View>
        )}

        {isClosed && (
          <View style={styles.closedBanner}>
            <Ionicons name="checkmark-circle-outline" size={18} color="#34C759" />
            <Text style={styles.closedBannerText}>Questo ticket è stato chiuso</Text>
          </View>
        )}
      </ScrollView>

      {!isClosed && (
        <View style={[styles.replyBar, { paddingBottom: insets.bottom + 8 }]}>
          <TextInput
            style={styles.replyInput}
            value={replyText}
            onChangeText={setReplyText}
            placeholder="Scrivi un messaggio..."
            placeholderTextColor={colors.textTertiary}
            multiline
            maxLength={2000}
          />
          <Pressable
            style={[styles.sendBtn, (!replyText.trim() || sending) && { opacity: 0.5 }]}
            onPress={sendReply}
            disabled={!replyText.trim() || sending}
          >
            {sending ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <Ionicons name="send" size={18} color="#fff" />
            )}
          </Pressable>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  headerCenter: {
    flex: 1,
    paddingHorizontal: 12,
    gap: 4,
  },
  headerTitle: {
    fontSize: 15,
    fontFamily: 'Inter_600SemiBold',
    color: colors.text,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  statusLabel: {
    fontSize: 12,
    fontFamily: 'Inter_600SemiBold',
  },
  categoryLabel: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    color: colors.textTertiary,
  },
  loadingContainer: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  messagesScroll: { flex: 1 },
  messageWrapper: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    maxWidth: '85%',
  },
  messageWrapperLeft: { alignSelf: 'flex-start' },
  messageWrapperRight: { alignSelf: 'flex-end', flexDirection: 'row-reverse' },
  adminAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  aiAvatar: {
    backgroundColor: '#6C5CE7',
  },
  messageBubble: {
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 4,
  },
  bubbleAdmin: {
    backgroundColor: colors.card,
    borderBottomLeftRadius: 4,
  },
  bubbleAI: {
    backgroundColor: '#6C5CE7',
    borderBottomLeftRadius: 4,
  },
  bubbleUser: {
    backgroundColor: colors.accent,
    borderBottomRightRadius: 4,
  },
  aiBadgeRow: {
    flexDirection: 'row',
    marginBottom: 2,
  },
  aiBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  aiBadgeText: {
    fontSize: 10,
    fontFamily: 'Inter_700Bold',
    color: '#fff',
  },
  senderName: {
    fontSize: 11,
    fontFamily: 'Inter_600SemiBold',
    color: colors.accent,
    marginBottom: 2,
  },
  messageText: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    lineHeight: 21,
  },
  messageTextAdmin: { color: colors.text },
  messageTextAI: { color: '#fff' },
  messageTextUser: { color: '#fff' },
  messageTime: {
    fontSize: 10,
    fontFamily: 'Inter_400Regular',
    marginTop: 2,
    alignSelf: 'flex-end',
  },
  orderRefCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.card,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 4,
  },
  orderRefIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: colors.accentLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orderRefLabel: {
    fontSize: 11,
    fontFamily: 'Inter_400Regular',
    color: colors.textTertiary,
  },
  orderRefId: {
    fontSize: 14,
    fontFamily: 'Inter_700Bold',
    color: colors.text,
  },
  closeSuggestionBanner: {
    backgroundColor: 'rgba(108,92,231,0.1)',
    borderRadius: 14,
    padding: 14,
    gap: 10,
    borderWidth: 1,
    borderColor: 'rgba(108,92,231,0.3)',
    marginTop: 4,
  },
  closeSuggestionTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  closeSuggestionIcon: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: 'rgba(108,92,231,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeSuggestionTitle: {
    fontSize: 14,
    fontFamily: 'Inter_700Bold',
    color: '#6C5CE7',
  },
  closeSuggestionText: {
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
    lineHeight: 19,
  },
  closeSuggestionActions: {
    flexDirection: 'row',
    gap: 10,
  },
  closeSuggestionBtn: {
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 44,
    minHeight: 40,
  },
  closeSuggestionBtnConfirm: {
    backgroundColor: '#6C5CE7',
    flex: 1,
  },
  closeSuggestionBtnConfirmText: {
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
    color: '#fff',
  },
  closeSuggestionBtnDismiss: {
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
  },
  closeSuggestionBtnDismissText: {
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
    color: colors.textSecondary,
  },
  closedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: 'rgba(52,199,89,0.1)',
    borderRadius: 12,
    padding: 12,
    marginTop: 8,
  },
  closedBannerText: {
    fontSize: 13,
    fontFamily: 'Inter_600SemiBold',
    color: '#34C759',
  },
  replyBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
  replyInput: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: colors.text,
    maxHeight: 120,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
