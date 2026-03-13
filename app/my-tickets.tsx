import { useState, useMemo, useCallback } from 'react';
import {
  StyleSheet, Text, View, ScrollView, Pressable, Platform,
  RefreshControl, ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useTheme } from '@/contexts/ThemeContext';
import { useAuth } from '@/contexts/AuthContext';
import { ThemeColors } from '@/constants/colors';
import { getApiUrl } from '@/lib/query-client';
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

function formatDate(dateString: string) {
  const d = new Date(dateString);
  return d.toLocaleDateString('it-IT', { day: '2-digit', month: 'short', year: 'numeric' });
}

export default function MyTicketsScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const topPadding = Platform.OS === 'web' ? 67 : insets.top;
  const { customer, isLoggedIn } = useAuth();
  const [refreshing, setRefreshing] = useState(false);

  const queryParams = isLoggedIn && customer
    ? `?customer_id=${customer.id}`
    : null;

  const { data: tickets, isLoading, refetch } = useQuery<any[]>({
    queryKey: ['/api/tickets', queryParams],
    queryFn: async () => {
      if (!queryParams) return [];
      const baseUrl = getApiUrl();
      const url = new URL(`/api/tickets${queryParams}`, baseUrl);
      const res = await fetch(url.toString(), { credentials: 'include' });
      if (!res.ok) throw new Error('Errore nel caricamento');
      return res.json();
    },
    enabled: !!queryParams,
    refetchOnMount: 'always',
    refetchInterval: 30000,
  });

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  }, [refetch]);

  if (!isLoggedIn) {
    return (
      <View style={styles.container}>
        <View style={[styles.header, { paddingTop: topPadding + 4 }]}>
          <Pressable style={styles.backBtn} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={22} color={colors.text} />
          </Pressable>
          <Text style={styles.headerTitle}>I miei ticket</Text>
          <View style={{ width: 40 }} />
        </View>
        <View style={styles.emptyState}>
          <Ionicons name="lock-closed-outline" size={48} color={colors.textTertiary} />
          <Text style={styles.emptyTitle}>Accedi per vedere i tuoi ticket</Text>
          <Text style={styles.emptySubtitle}>Effettua il login per gestire le tue richieste di assistenza</Text>
          <Pressable style={styles.cta} onPress={() => router.push('/(auth)/login' as any)}>
            <Text style={styles.ctaText}>Accedi</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: topPadding + 4 }]}>
        <Pressable style={styles.backBtn} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </Pressable>
        <Text style={styles.headerTitle}>I miei ticket</Text>
        <Pressable style={styles.newBtn} onPress={() => router.push('/new-ticket' as any)}>
          <Ionicons name="add" size={22} color="#fff" />
        </Pressable>
      </View>

      {isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator color={colors.accent} size="large" />
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={{ paddingBottom: 40 }}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />}
        >
          {!tickets || tickets.length === 0 ? (
            <View style={styles.emptyState}>
              <Ionicons name="ticket-outline" size={48} color={colors.textTertiary} />
              <Text style={styles.emptyTitle}>Nessun ticket aperto</Text>
              <Text style={styles.emptySubtitle}>Hai bisogno di assistenza? Apri un nuovo ticket e ti risponderemo al più presto.</Text>
              <Pressable style={styles.cta} onPress={() => router.push('/new-ticket' as any)}>
                <Text style={styles.ctaText}>Apri un ticket</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.listContainer}>
              {tickets.map((ticket: any) => {
                const statusCfg = STATUS_CONFIG[ticket.status] || STATUS_CONFIG.open;
                const categoryLabel = CATEGORY_LABELS[ticket.category] || ticket.category;
                return (
                  <Pressable
                    key={ticket.id}
                    style={({ pressed }) => [styles.ticketCard, pressed && { opacity: 0.75 }]}
                    onPress={() => router.push(`/ticket/${ticket.id}` as any)}
                  >
                    <View style={styles.ticketHeader}>
                      <View style={[styles.statusDot, { backgroundColor: statusCfg.color }]} />
                      <Text style={[styles.statusBadge, { color: statusCfg.color }]}>{statusCfg.label}</Text>
                      <Text style={styles.ticketId}>#{ticket.id}</Text>
                      {ticket.last_sender_type === 'admin' && ticket.status !== 'closed' && (
                        <View style={styles.newReplyBadge}>
                          <Text style={styles.newReplyText}>Nuova risposta</Text>
                        </View>
                      )}
                      {ticket.last_sender_type === 'ai' && ticket.status !== 'closed' && (
                        <View style={styles.aiBadge}>
                          <Ionicons name="sparkles" size={10} color="#fff" />
                          <Text style={styles.newReplyText}>Assistente AI</Text>
                        </View>
                      )}
                    </View>
                    <Text style={styles.ticketSubject} numberOfLines={2}>{ticket.subject}</Text>
                    <View style={styles.ticketFooter}>
                      <View style={styles.categoryTag}>
                        <Text style={styles.categoryText}>{categoryLabel}</Text>
                      </View>
                      <Text style={styles.ticketDate}>{formatDate(ticket.created_at)}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}
        </ScrollView>
      )}
    </View>
  );
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  newBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontFamily: 'Inter_600SemiBold',
    color: colors.text,
  },
  scroll: { flex: 1 },
  loadingContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 80 },
  listContainer: { paddingHorizontal: 20, paddingTop: 8, gap: 12 },
  ticketCard: {
    backgroundColor: colors.card,
    borderRadius: 14,
    padding: 16,
    gap: 10,
  },
  ticketHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusBadge: {
    fontSize: 12,
    fontFamily: 'Inter_600SemiBold',
    flex: 1,
  },
  ticketId: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    color: colors.textTertiary,
  },
  ticketSubject: {
    fontSize: 15,
    fontFamily: 'Inter_600SemiBold',
    color: colors.text,
    lineHeight: 22,
  },
  ticketFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  categoryTag: {
    backgroundColor: colors.accentLight,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  categoryText: {
    fontSize: 11,
    fontFamily: 'Inter_600SemiBold',
    color: colors.accent,
  },
  ticketDate: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    color: colors.textTertiary,
  },
  newReplyBadge: {
    backgroundColor: colors.accent,
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 2,
    marginLeft: 4,
  },
  newReplyText: {
    fontSize: 10,
    fontFamily: 'Inter_700Bold',
    color: '#fff',
  },
  aiBadge: {
    backgroundColor: '#6C5CE7',
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 2,
    marginLeft: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 40,
    paddingTop: 80,
    gap: 12,
  },
  emptyTitle: {
    fontSize: 18,
    fontFamily: 'Inter_700Bold',
    color: colors.text,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 21,
  },
  cta: {
    backgroundColor: colors.accent,
    paddingHorizontal: 28,
    paddingVertical: 12,
    borderRadius: 12,
    marginTop: 8,
  },
  ctaText: {
    fontSize: 15,
    fontFamily: 'Inter_600SemiBold',
    color: '#fff',
  },
});
