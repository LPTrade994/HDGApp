import { StyleSheet, Text, View, ScrollView, Pressable, ActivityIndicator, Platform, RefreshControl } from 'react-native';
import { useMemo, useCallback } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { getQueryFn } from '@/lib/query-client';
import { ThemeColors } from '@/constants/colors';
import { useState } from 'react';

const LEVEL_CONFIG = {
  Bronzo: { color: '#CD7F32', gradient: ['#CD7F32', '#A0522D'], icon: 'trophy-outline' as const, nextAt: 500 },
  Argento: { color: '#C0C0C0', gradient: ['#C0C0C0', '#808080'], icon: 'trophy-outline' as const, nextAt: 2000 },
  Oro: { color: '#FFD700', gradient: ['#FFD700', '#DAA520'], icon: 'trophy' as const, nextAt: 5000 },
  Platino: { color: '#E5E4E2', gradient: ['#E5E4E2', '#B0AEB0'], icon: 'trophy' as const, nextAt: null },
};

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('it-IT', { day: '2-digit', month: 'short', year: 'numeric' });
}

function getTypeLabel(type: string): string {
  switch (type) {
    case 'earn': return 'Acquisto';
    case 'redeem': return 'Riscatto';
    case 'expire': return 'Scaduto';
    case 'manual': return 'Rettifica';
    default: return type;
  }
}

function getStatusLabel(status: string): string {
  switch (status) {
    case 'pending': return 'In attesa';
    case 'confirmed': return 'Confermato';
    case 'cancelled': return 'Annullato';
    default: return status;
  }
}

export default function LoyaltyCardScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const { customer, isLoggedIn } = useAuth();
  const topPadding = Platform.OS === 'web' ? 67 : insets.top;
  const [refreshing, setRefreshing] = useState(false);

  const cardQuery = useQuery<any>({
    queryKey: [`/api/loyalty/card?customer_id=${customer?.id}`],
    queryFn: getQueryFn({ on401: 'returnNull' }),
    enabled: isLoggedIn && !!customer?.id,
  });

  const card = cardQuery.data;
  const level = card?.level || 'Bronzo';
  const levelConfig = LEVEL_CONFIG[level as keyof typeof LEVEL_CONFIG] || LEVEL_CONFIG.Bronzo;

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await cardQuery.refetch();
    setRefreshing(false);
  }, [cardQuery]);

  if (!isLoggedIn) {
    return (
      <View style={[styles.container, { paddingTop: topPadding }]}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="chevron-back" size={24} color={colors.text} />
          </Pressable>
          <Text style={styles.headerTitle}>Carta Fedeltà</Text>
        </View>
        <View style={styles.centerContent}>
          <Ionicons name="card-outline" size={64} color={colors.textTertiary} />
          <Text style={styles.emptyTitle}>Accedi per vedere la tua carta</Text>
          <Text style={styles.emptySubtitle}>Guadagna punti con ogni acquisto e ottieni sconti esclusivi.</Text>
          <Pressable style={styles.loginBtn} onPress={() => router.push('/(auth)/login' as any)}>
            <Text style={styles.loginBtnText}>Accedi</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  if (cardQuery.isLoading) {
    return (
      <View style={[styles.container, { paddingTop: topPadding }]}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="chevron-back" size={24} color={colors.text} />
          </Pressable>
          <Text style={styles.headerTitle}>Carta Fedeltà</Text>
        </View>
        <View style={styles.centerContent}>
          <ActivityIndicator size="large" color={colors.accent} />
        </View>
      </View>
    );
  }

  if (!card?.program_active) {
    return (
      <View style={[styles.container, { paddingTop: topPadding }]}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="chevron-back" size={24} color={colors.text} />
          </Pressable>
          <Text style={styles.headerTitle}>Carta Fedeltà</Text>
        </View>
        <View style={styles.centerContent}>
          <Ionicons name="time-outline" size={64} color={colors.textTertiary} />
          <Text style={styles.emptyTitle}>Programma temporaneamente inattivo</Text>
          <Text style={styles.emptySubtitle}>Il programma fedeltà sarà disponibile a breve.</Text>
        </View>
      </View>
    );
  }

  const points = card?.points || 0;
  const pendingPoints = card?.pending_points || 0;
  const totalCashback = card?.total_cashback_earned || 0;
  const progressToNext = card?.progress_to_next || 0;
  const nextThreshold = card?.next_level_threshold;
  const settings = card?.settings || {};

  return (
    <View style={[styles.container, { paddingTop: topPadding }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={24} color={colors.text} />
        </Pressable>
        <Text style={styles.headerTitle}>Carta Fedeltà</Text>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={{ paddingBottom: 40 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />}
      >
        <View style={[styles.loyaltyCard, { borderColor: levelConfig.color }]}>
          <View style={styles.cardHeader}>
            <View>
              <Text style={styles.cardBrand}>HDGaming</Text>
              <Text style={styles.cardName}>{customer?.first_name} {customer?.last_name}</Text>
            </View>
            <View style={[styles.levelBadge, { backgroundColor: levelConfig.color }]}>
              <Ionicons name={levelConfig.icon} size={14} color="#fff" />
              <Text style={styles.levelText}>{level}</Text>
            </View>
          </View>

          <View style={styles.cardPoints}>
            <Text style={styles.pointsNumber}>{points.toLocaleString('it-IT')}</Text>
            <Text style={styles.pointsLabel}>PUNTI</Text>
          </View>

          {pendingPoints > 0 && (
            <Text style={styles.pendingText}>+ {pendingPoints.toLocaleString('it-IT')} in attesa di conferma</Text>
          )}

          {nextThreshold && (
            <View style={styles.progressSection}>
              <View style={styles.progressBarBg}>
                <View style={[styles.progressBarFill, { width: `${progressToNext}%`, backgroundColor: levelConfig.color }]} />
              </View>
              <Text style={styles.progressLabel}>
                {progressToNext}% verso il livello successivo ({nextThreshold.toLocaleString('it-IT')} pt)
              </Text>
            </View>
          )}
        </View>

        <View style={styles.statsRow}>
          <View style={styles.statBox}>
            <Text style={styles.statValue}>€{totalCashback.toFixed(2)}</Text>
            <Text style={styles.statLabel}>Cashback totale</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statBox}>
            <Text style={styles.statValue}>{(settings.points_per_euro || 10)} pt/€</Text>
            <Text style={styles.statLabel}>Per ogni euro</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statBox}>
            <Text style={styles.statValue}>{settings.cashback_percentage || 2}%</Text>
            <Text style={styles.statLabel}>Cashback ordine</Text>
          </View>
        </View>

        {points >= (settings.min_points_redeem || 500) && (
          <Pressable style={styles.redeemBtn} onPress={() => router.push('/redeem-points' as any)}>
            <Ionicons name="gift-outline" size={20} color="#fff" />
            <Text style={styles.redeemBtnText}>Riscatta Punti</Text>
            <Ionicons name="chevron-forward" size={18} color="#fff" />
          </Pressable>
        )}

        {points < (settings.min_points_redeem || 500) && (
          <View style={styles.redeemInfoBox}>
            <Ionicons name="information-circle-outline" size={18} color={colors.textSecondary} />
            <Text style={styles.redeemInfoText}>
              Ti mancano {((settings.min_points_redeem || 500) - points).toLocaleString('it-IT')} punti per poter riscattare uno sconto.
            </Text>
          </View>
        )}

        <View style={styles.howItWorksCard}>
          <Text style={styles.sectionTitle}>Come funziona</Text>
          <View style={styles.howRow}>
            <View style={[styles.howIcon, { backgroundColor: colors.accentLight }]}>
              <Ionicons name="cart-outline" size={20} color={colors.accent} />
            </View>
            <View style={styles.howText}>
              <Text style={styles.howTitle}>Acquista e guadagna</Text>
              <Text style={styles.howDesc}>Ogni euro speso ti dà {settings.points_per_euro || 10} punti e il {settings.cashback_percentage || 2}% di cashback.</Text>
            </View>
          </View>
          <View style={styles.howRow}>
            <View style={[styles.howIcon, { backgroundColor: colors.accentLight }]}>
              <Ionicons name="gift-outline" size={20} color={colors.accent} />
            </View>
            <View style={styles.howText}>
              <Text style={styles.howTitle}>Riscatta sconti</Text>
              <Text style={styles.howDesc}>Da {settings.min_points_redeem || 500} punti puoi generare un codice sconto (vale €{((settings.min_points_redeem || 500) * (settings.euro_per_point || 0.01)).toFixed(2)}).</Text>
            </View>
          </View>
          <View style={styles.howRow}>
            <View style={[styles.howIcon, { backgroundColor: colors.accentLight }]}>
              <Ionicons name="checkmark-circle-outline" size={20} color={colors.accent} />
            </View>
            <View style={styles.howText}>
              <Text style={styles.howTitle}>Punti sicuri</Text>
              <Text style={styles.howDesc}>I punti vengono confermati solo dopo la consegna dell'ordine.</Text>
            </View>
          </View>
        </View>

        {card?.recent_transactions && card.recent_transactions.length > 0 && (
          <View style={styles.historyCard}>
            <View style={styles.historyHeader}>
              <Text style={styles.sectionTitle}>Ultime transazioni</Text>
              <Pressable onPress={() => router.push('/loyalty-history' as any)}>
                <Text style={styles.seeAll}>Vedi tutto</Text>
              </Pressable>
            </View>
            {card.recent_transactions.map((tx: any) => (
              <View key={tx.id} style={styles.txRow}>
                <View style={[styles.txIcon, { backgroundColor: tx.points > 0 ? `${colors.success}20` : `${colors.error}20` }]}>
                  <Ionicons
                    name={tx.points > 0 ? 'add-circle-outline' : 'remove-circle-outline'}
                    size={18}
                    color={tx.points > 0 ? colors.success : colors.error}
                  />
                </View>
                <View style={styles.txInfo}>
                  <Text style={styles.txDesc}>{tx.description || getTypeLabel(tx.type)}</Text>
                  <Text style={styles.txMeta}>{formatDate(tx.created_at)} · {getStatusLabel(tx.status)}</Text>
                </View>
                <Text style={[styles.txPoints, { color: tx.points > 0 ? colors.success : colors.error }]}>
                  {tx.points > 0 ? '+' : ''}{tx.points} pt
                </Text>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingBottom: 16, gap: 12 },
  backBtn: { padding: 4 },
  headerTitle: { fontSize: 20, fontFamily: 'Inter_700Bold', color: colors.text },
  scroll: { flex: 1 },
  centerContent: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40, gap: 16 },
  emptyTitle: { fontSize: 18, fontFamily: 'Inter_600SemiBold', color: colors.text, textAlign: 'center' },
  emptySubtitle: { fontSize: 14, fontFamily: 'Inter_400Regular', color: colors.textSecondary, textAlign: 'center', lineHeight: 21 },
  loginBtn: { backgroundColor: colors.accent, paddingHorizontal: 32, paddingVertical: 14, borderRadius: 14, marginTop: 8 },
  loginBtnText: { fontSize: 15, fontFamily: 'Inter_600SemiBold', color: '#fff' },
  loyaltyCard: {
    marginHorizontal: 20,
    marginTop: 8,
    marginBottom: 16,
    backgroundColor: colors.card,
    borderRadius: 20,
    padding: 24,
    borderWidth: 1.5,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 24 },
  cardBrand: { fontSize: 13, fontFamily: 'Inter_700Bold', color: colors.textTertiary, letterSpacing: 1, marginBottom: 4 },
  cardName: { fontSize: 16, fontFamily: 'Inter_600SemiBold', color: colors.text },
  levelBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 20 },
  levelText: { fontSize: 12, fontFamily: 'Inter_700Bold', color: '#fff' },
  cardPoints: { alignItems: 'flex-start', marginBottom: 8 },
  pointsNumber: { fontSize: 48, fontFamily: 'Inter_700Bold', color: colors.text, lineHeight: 54 },
  pointsLabel: { fontSize: 12, fontFamily: 'Inter_500Medium', color: colors.textTertiary, letterSpacing: 2, marginTop: 2 },
  pendingText: { fontSize: 12, fontFamily: 'Inter_400Regular', color: colors.textSecondary, marginBottom: 12 },
  progressSection: { marginTop: 16 },
  progressBarBg: { height: 6, backgroundColor: colors.border, borderRadius: 3, overflow: 'hidden', marginBottom: 6 },
  progressBarFill: { height: 6, borderRadius: 3 },
  progressLabel: { fontSize: 11, fontFamily: 'Inter_400Regular', color: colors.textSecondary },
  statsRow: {
    flexDirection: 'row',
    marginHorizontal: 20,
    backgroundColor: colors.card,
    borderRadius: 16,
    marginBottom: 16,
    padding: 16,
  },
  statBox: { flex: 1, alignItems: 'center' },
  statDivider: { width: 1, backgroundColor: colors.border, marginVertical: 4 },
  statValue: { fontSize: 16, fontFamily: 'Inter_700Bold', color: colors.text, marginBottom: 2 },
  statLabel: { fontSize: 11, fontFamily: 'Inter_400Regular', color: colors.textSecondary, textAlign: 'center' },
  redeemBtn: {
    marginHorizontal: 20,
    backgroundColor: colors.accent,
    borderRadius: 16,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 16,
  },
  redeemBtnText: { fontSize: 16, fontFamily: 'Inter_700Bold', color: '#fff', flex: 1, textAlign: 'center' },
  redeemInfoBox: {
    marginHorizontal: 20,
    backgroundColor: colors.card,
    borderRadius: 12,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 16,
  },
  redeemInfoText: { flex: 1, fontSize: 13, fontFamily: 'Inter_400Regular', color: colors.textSecondary, lineHeight: 19 },
  howItWorksCard: { marginHorizontal: 20, backgroundColor: colors.card, borderRadius: 16, padding: 20, marginBottom: 16 },
  sectionTitle: { fontSize: 16, fontFamily: 'Inter_700Bold', color: colors.text, marginBottom: 16 },
  howRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 14, marginBottom: 16 },
  howIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  howText: { flex: 1 },
  howTitle: { fontSize: 14, fontFamily: 'Inter_600SemiBold', color: colors.text, marginBottom: 2 },
  howDesc: { fontSize: 13, fontFamily: 'Inter_400Regular', color: colors.textSecondary, lineHeight: 18 },
  historyCard: { marginHorizontal: 20, backgroundColor: colors.card, borderRadius: 16, padding: 20, marginBottom: 16 },
  historyHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  seeAll: { fontSize: 13, fontFamily: 'Inter_600SemiBold', color: colors.accent },
  txRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.border },
  txIcon: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  txInfo: { flex: 1 },
  txDesc: { fontSize: 13, fontFamily: 'Inter_500Medium', color: colors.text, marginBottom: 2 },
  txMeta: { fontSize: 11, fontFamily: 'Inter_400Regular', color: colors.textTertiary },
  txPoints: { fontSize: 14, fontFamily: 'Inter_700Bold' },
});
