import {
  StyleSheet, Text, View, ScrollView, Pressable, ActivityIndicator,
  Platform, Animated, Dimensions
} from 'react-native';
import { useMemo, useCallback, useRef, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { getQueryFn, apiRequest } from '@/lib/query-client';
import { ThemeColors } from '@/constants/colors';
import { RefreshControl } from 'react-native';

const SCREEN_W = Dimensions.get('window').width;
const CARD_W = SCREEN_W - 40;
const CARD_H = CARD_W / 1.586;

const TIER_CONFIG = {
  Bronzo: {
    gradient: ['#3d1f00', '#1a0a00', '#0a0500'] as const,
    accent: '#CD7F32',
    chipColor: '#CD7F32',
    nextAt: 500,
    icon: 'trophy-outline' as const,
  },
  Argento: {
    gradient: ['#2a2a2e', '#0d0d12', '#080810'] as const,
    accent: '#C0C0C0',
    chipColor: '#A8A8B0',
    nextAt: 2000,
    icon: 'trophy-outline' as const,
  },
  Oro: {
    gradient: ['#2e2400', '#1a1200', '#0a0800'] as const,
    accent: '#FFD700',
    chipColor: '#FFD700',
    nextAt: 5000,
    icon: 'trophy' as const,
  },
  Platino: {
    gradient: ['#1a1a2e', '#0a0a1a', '#050510'] as const,
    accent: '#E8E8FF',
    chipColor: '#C8C8E8',
    nextAt: null,
    icon: 'trophy' as const,
  },
};

function formatCardNumber(num: string): string {
  return num.replace(/(.{4})/g, '$1 ').trim();
}

function maskCardNumber(num: string): string {
  const last4 = num.slice(-4);
  return `•••• •••• •••• ${last4}`;
}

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

function ChipIcon({ color }: { color: string }) {
  return (
    <View style={{ width: 38, height: 28, borderRadius: 5, backgroundColor: color, opacity: 0.9, overflow: 'hidden', justifyContent: 'center' }}>
      <View style={{ flexDirection: 'row', paddingHorizontal: 3, gap: 2 }}>
        <View style={{ flex: 1, height: 8, backgroundColor: 'rgba(0,0,0,0.3)', borderRadius: 1 }} />
        <View style={{ flex: 1, height: 8, backgroundColor: 'rgba(0,0,0,0.3)', borderRadius: 1 }} />
      </View>
      <View style={{ height: 1, backgroundColor: 'rgba(0,0,0,0.25)', marginVertical: 2, marginHorizontal: 3 }} />
      <View style={{ flexDirection: 'row', paddingHorizontal: 3, gap: 2 }}>
        <View style={{ flex: 1, height: 8, backgroundColor: 'rgba(0,0,0,0.3)', borderRadius: 1 }} />
        <View style={{ flex: 1, height: 8, backgroundColor: 'rgba(0,0,0,0.3)', borderRadius: 1 }} />
      </View>
    </View>
  );
}

function WalletCard({
  tier, cardNumber, holderName, points, pendingPoints,
  totalCashback, cashbackPct, isFlipped, onFlip
}: {
  tier: keyof typeof TIER_CONFIG;
  cardNumber: string;
  holderName: string;
  points: number;
  pendingPoints: number;
  totalCashback: number;
  cashbackPct: number;
  isFlipped: boolean;
  onFlip: () => void;
}) {
  const cfg = TIER_CONFIG[tier];
  const flipAnim = useRef(new Animated.Value(0)).current;
  const isFlippedRef = useRef(false);

  const handleFlip = useCallback(() => {
    const toValue = isFlippedRef.current ? 0 : 1;
    isFlippedRef.current = !isFlippedRef.current;
    Animated.spring(flipAnim, { toValue, useNativeDriver: true, tension: 60, friction: 8 }).start();
    onFlip();
  }, [flipAnim, onFlip]);

  const frontRotate = flipAnim.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] });
  const backRotate = flipAnim.interpolate({ inputRange: [0, 1], outputRange: ['180deg', '360deg'] });
  const frontOpacity = flipAnim.interpolate({ inputRange: [0, 0.5, 0.5, 1], outputRange: [1, 1, 0, 0] });
  const backOpacity = flipAnim.interpolate({ inputRange: [0, 0.5, 0.5, 1], outputRange: [0, 0, 1, 1] });

  return (
    <Pressable onPress={handleFlip} style={{ width: CARD_W, height: CARD_H }}>
      <Animated.View style={[
        { position: 'absolute', width: CARD_W, height: CARD_H, backfaceVisibility: 'hidden' },
        { transform: [{ perspective: 1200 }, { rotateY: frontRotate }] },
        { opacity: frontOpacity }
      ]}>
        <LinearGradient
          colors={cfg.gradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.cardGradient, { shadowColor: cfg.accent }]}
        >
          <View style={styles.cardFront}>
            <View style={styles.cardTopRow}>
              <View>
                <Text style={styles.cardBrandLabel}>HDGaming</Text>
                <Text style={[styles.cardBrandSub, { color: cfg.accent }]}>Cashback Card</Text>
              </View>
              <View style={[styles.tierBadge, { borderColor: cfg.accent }]}>
                <Ionicons name={cfg.icon} size={11} color={cfg.accent} />
                <Text style={[styles.tierBadgeText, { color: cfg.accent }]}>{tier.toUpperCase()}</Text>
              </View>
            </View>

            <View style={styles.cardChipRow}>
              <ChipIcon color={cfg.chipColor} />
              <View style={{ marginLeft: 10, opacity: 0.6 }}>
                <View style={{ flexDirection: 'row', gap: 3 }}>
                  {[0,1,2].map(i => (
                    <View key={i} style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: cfg.accent, opacity: i === 2 ? 0.5 : 0.3 }} />
                  ))}
                </View>
              </View>
            </View>

            <Text style={styles.cardNumber}>{maskCardNumber(cardNumber)}</Text>

            <View style={styles.cardBottomRow}>
              <View>
                <Text style={styles.cardHolderLabel}>TITOLARE</Text>
                <Text style={styles.cardHolderName}>{holderName.toUpperCase()}</Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={styles.cardHolderLabel}>PUNTI</Text>
                <Text style={[styles.cardPointsValue, { color: cfg.accent }]}>{points.toLocaleString('it-IT')}</Text>
              </View>
            </View>

            <View style={styles.cardTapHint}>
              <Ionicons name="sync-outline" size={10} color="rgba(255,255,255,0.35)" />
              <Text style={styles.cardTapHintText}>tocca per girare</Text>
            </View>
          </View>
        </LinearGradient>
      </Animated.View>

      <Animated.View style={[
        { position: 'absolute', width: CARD_W, height: CARD_H, backfaceVisibility: 'hidden' },
        { transform: [{ perspective: 1200 }, { rotateY: backRotate }] },
        { opacity: backOpacity }
      ]}>
        <LinearGradient
          colors={cfg.gradient}
          start={{ x: 1, y: 1 }}
          end={{ x: 0, y: 0 }}
          style={styles.cardGradient}
        >
          <View style={styles.cardBack}>
            <View style={styles.magneticStripe} />
            <View style={styles.cardBackContent}>
              <View style={styles.cardBackRow}>
                <Ionicons name="wallet-outline" size={14} color={cfg.accent} />
                <Text style={[styles.cardBackLabel, { color: cfg.accent }]}>Cashback disponibile</Text>
              </View>
              <Text style={[styles.cardBackValue, { color: '#fff' }]}>€{totalCashback.toFixed(2)}</Text>
              <View style={[styles.cardBackDivider, { backgroundColor: cfg.accent, opacity: 0.2 }]} />
              <View style={styles.cardBackRow}>
                <Text style={styles.cardBackSmall}>Percentuale cashback per ordine</Text>
                <Text style={[styles.cardBackSmallBold, { color: cfg.accent }]}>{cashbackPct}%</Text>
              </View>
              {pendingPoints > 0 && (
                <Text style={styles.cardBackPending}>+{pendingPoints.toLocaleString('it-IT')} punti in attesa di conferma</Text>
              )}
            </View>
            <View style={styles.cardBackBrand}>
              <Text style={[styles.cardBrandLabel, { opacity: 0.4 }]}>HDGaming</Text>
            </View>
          </View>
        </LinearGradient>
      </Animated.View>
    </Pressable>
  );
}

function ActivationScreen({ customer, settings, onSubscribe, isSubscribing }: any) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const cfg = TIER_CONFIG.Bronzo;

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={{ paddingBottom: 48 }} showsVerticalScrollIndicator={false}>
      <View style={styles.activationHero}>
        <LinearGradient
          colors={['#1a0a00', '#0a0500']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.previewCard, { opacity: 0.7 }]}
        >
          <View style={styles.cardFront}>
            <View style={styles.cardTopRow}>
              <Text style={styles.cardBrandLabel}>HDGaming</Text>
              <View style={[styles.tierBadge, { borderColor: '#CD7F32' }]}>
                <Text style={[styles.tierBadgeText, { color: '#CD7F32' }]}>BRONZO</Text>
              </View>
            </View>
            <View style={styles.cardChipRow}>
              <ChipIcon color="#CD7F32" />
            </View>
            <Text style={styles.cardNumber}>•••• •••• •••• ••••</Text>
            <View style={styles.cardBottomRow}>
              <View>
                <Text style={styles.cardHolderLabel}>TITOLARE</Text>
                <Text style={styles.cardHolderName}>IL TUO NOME</Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={styles.cardHolderLabel}>PUNTI</Text>
                <Text style={[styles.cardPointsValue, { color: '#CD7F32' }]}>0</Text>
              </View>
            </View>
          </View>
        </LinearGradient>

        <View style={styles.blurOverlay}>
          <Ionicons name="lock-closed" size={28} color="#CD7F32" />
          <Text style={styles.blurTitle}>La tua HDGaming Card</Text>
          <Text style={styles.blurSub}>Attiva la carta per iniziare a guadagnare cashback</Text>
        </View>
      </View>

      <View style={styles.activationBody}>
        <Text style={styles.activationTitle}>Cosa otterrai</Text>

        {[
          { icon: 'card-outline' as const, title: 'Carta cashback personale', desc: `Un numero carta unico generato per te. ${settings?.cashback_percentage || 2}% di cashback su ogni ordine qualificante.` },
          { icon: 'gift-outline' as const, title: 'Punti su ogni acquisto', desc: `${settings?.points_per_euro || 10} punti per ogni euro speso. Da ${settings?.min_points_redeem || 500} punti puoi generare codici sconto.` },
          { icon: 'trending-up-outline' as const, title: 'Livelli fedeltà', desc: 'Scala da Bronzo a Platino. Più acquisti, più vantaggi esclusivi.' },
          { icon: 'shield-checkmark-outline' as const, title: 'Sicuro e monitorabile', desc: 'I punti sono confermati solo dopo la consegna. Zero rischi, massima trasparenza.' },
        ].map((item, i) => (
          <View key={i} style={styles.benefitRow}>
            <View style={[styles.benefitIcon, { backgroundColor: '#CD7F3220' }]}>
              <Ionicons name={item.icon} size={20} color="#CD7F32" />
            </View>
            <View style={styles.benefitText}>
              <Text style={styles.benefitTitle}>{item.title}</Text>
              <Text style={styles.benefitDesc}>{item.desc}</Text>
            </View>
          </View>
        ))}

        {settings?.eligible_payment_methods && !settings.eligible_payment_methods.includes('all') && (
          <View style={styles.eligibleMethods}>
            <Text style={styles.eligibleTitle}>Metodi abilitati al cashback</Text>
            <View style={styles.eligibleList}>
              {settings.eligible_payment_methods.map((m: string) => (
                <View key={m} style={styles.eligibleChip}>
                  <Ionicons
                    name={m === 'stripe' ? 'card-outline' : m === 'apple_pay' ? 'logo-apple' : 'logo-google'}
                    size={14} color="#fff"
                  />
                  <Text style={styles.eligibleChipText}>
                    {m === 'stripe' ? 'Carta / Stripe' : m === 'apple_pay' ? 'Apple Pay' : 'Google Pay'}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}

        <Pressable
          style={[styles.activateBtn, isSubscribing && { opacity: 0.7 }]}
          onPress={onSubscribe}
          disabled={isSubscribing}
        >
          {isSubscribing ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <>
              <Ionicons name="card-outline" size={20} color="#fff" />
              <Text style={styles.activateBtnText}>Attiva la tua HDGaming Card</Text>
            </>
          )}
        </Pressable>
        <Text style={styles.activateSub}>Gratuita · Nessun costo · Sempre</Text>
      </View>
    </ScrollView>
  );
}

export default function LoyaltyCardScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const { customer, isLoggedIn } = useAuth();
  const topPadding = Platform.OS === 'web' ? 67 : insets.top;
  const [refreshing, setRefreshing] = useState(false);
  const [isFlipped, setIsFlipped] = useState(false);
  const queryClient = useQueryClient();

  const cardQuery = useQuery<any>({
    queryKey: [`/api/loyalty/card?customer_id=${customer?.id}`],
    queryFn: getQueryFn({ on401: 'returnNull' }),
    enabled: isLoggedIn && !!customer?.id,
  });

  const subscribeMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest('POST', '/api/loyalty/subscribe', { customer_id: customer?.id });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/loyalty/card?customer_id=${customer?.id}`] });
    },
  });

  const card = cardQuery.data;
  const tier = (card?.level || 'Bronzo') as keyof typeof TIER_CONFIG;
  const settings = card?.settings || {};

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await cardQuery.refetch();
    setRefreshing(false);
  }, [cardQuery]);

  const holderName = `${customer?.first_name || ''} ${customer?.last_name || ''}`.trim() || 'HDGaming User';

  if (!isLoggedIn) {
    return (
      <View style={[styles.container, { paddingTop: topPadding }]}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="chevron-back" size={24} color={colors.text} />
          </Pressable>
          <Text style={styles.headerTitle}>HDGaming Card</Text>
        </View>
        <View style={styles.centerContent}>
          <Ionicons name="card-outline" size={64} color={colors.textTertiary} />
          <Text style={styles.emptyTitle}>Accedi per vedere la tua carta</Text>
          <Text style={styles.emptySubtitle}>Guadagna cashback con ogni acquisto.</Text>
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
          <Text style={styles.headerTitle}>HDGaming Card</Text>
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
          <Text style={styles.headerTitle}>HDGaming Card</Text>
        </View>
        <View style={styles.centerContent}>
          <Ionicons name="time-outline" size={64} color={colors.textTertiary} />
          <Text style={styles.emptyTitle}>Programma temporaneamente inattivo</Text>
          <Text style={styles.emptySubtitle}>Il programma fedeltà sarà disponibile a breve.</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: topPadding }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={24} color={colors.text} />
        </Pressable>
        <Text style={styles.headerTitle}>HDGaming Card</Text>
        {card?.subscribed && (
          <Pressable onPress={() => router.push('/loyalty-history' as any)} style={styles.historyBtn}>
            <Ionicons name="time-outline" size={22} color={colors.textSecondary} />
          </Pressable>
        )}
      </View>

      {!card?.subscribed ? (
        <ActivationScreen
          customer={customer}
          settings={settings}
          onSubscribe={() => subscribeMutation.mutate()}
          isSubscribing={subscribeMutation.isPending}
        />
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={{ paddingBottom: 48 }}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />}
        >
          {!card.card_active && (
            <View style={styles.suspendedBanner}>
              <Ionicons name="warning-outline" size={16} color="#FF9500" />
              <Text style={styles.suspendedText}>Carta sospesa — contatta il supporto</Text>
            </View>
          )}

          <View style={styles.cardContainer}>
            <WalletCard
              tier={tier}
              cardNumber={card.card_number || '0000000000000000'}
              holderName={holderName}
              points={card.points || 0}
              pendingPoints={card.pending_points || 0}
              totalCashback={card.total_cashback_earned || 0}
              cashbackPct={settings.cashback_percentage || 2}
              isFlipped={isFlipped}
              onFlip={() => setIsFlipped(f => !f)}
            />
          </View>

          {card.next_level_threshold && (
            <View style={styles.progressSection}>
              <View style={styles.progressBarBg}>
                <View style={[styles.progressBarFill, {
                  width: `${card.progress_to_next || 0}%`,
                  backgroundColor: TIER_CONFIG[tier].accent
                }]} />
              </View>
              <Text style={styles.progressLabel}>
                {card.progress_to_next}% verso {Object.keys(TIER_CONFIG)[Object.keys(TIER_CONFIG).indexOf(tier) + 1]} · {card.next_level_threshold.toLocaleString('it-IT')} pt
              </Text>
            </View>
          )}

          <View style={styles.statsRow}>
            <View style={styles.statBox}>
              <Text style={styles.statValue}>{(card.points || 0).toLocaleString('it-IT')}</Text>
              <Text style={styles.statLabel}>Punti disponibili</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statBox}>
              <Text style={styles.statValue}>€{(card.total_cashback_earned || 0).toFixed(2)}</Text>
              <Text style={styles.statLabel}>Cashback totale</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statBox}>
              <Text style={styles.statValue}>{settings.cashback_percentage || 2}%</Text>
              <Text style={styles.statLabel}>Cashback / ordine</Text>
            </View>
          </View>

          {(card.points || 0) >= (settings.min_points_redeem || 500) ? (
            <Pressable style={styles.redeemBtn} onPress={() => router.push('/redeem-points' as any)}>
              <Ionicons name="gift-outline" size={20} color="#fff" />
              <Text style={styles.redeemBtnText}>Riscatta Punti</Text>
              <Ionicons name="chevron-forward" size={18} color="#fff" />
            </Pressable>
          ) : (
            <View style={styles.redeemInfoBox}>
              <Ionicons name="information-circle-outline" size={18} color={colors.textSecondary} />
              <Text style={styles.redeemInfoText}>
                Ti mancano {((settings.min_points_redeem || 500) - (card.points || 0)).toLocaleString('it-IT')} punti per il prossimo riscatto.
              </Text>
            </View>
          )}

          {card.recent_transactions && card.recent_transactions.length > 0 && (
            <View style={styles.historyCard}>
              <View style={styles.historyHeader}>
                <Text style={styles.sectionTitle}>Ultime transazioni</Text>
                <Pressable onPress={() => router.push('/loyalty-history' as any)}>
                  <Text style={styles.seeAll}>Vedi tutto</Text>
                </Pressable>
              </View>
              {card.recent_transactions.map((tx: any) => (
                <View key={tx.id} style={styles.txRow}>
                  <View style={[styles.txIcon, {
                    backgroundColor: tx.points > 0 ? `${colors.success}20` : `${colors.error}20`
                  }]}>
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

          {settings?.eligible_payment_methods && !settings.eligible_payment_methods.includes('all') && (
            <View style={styles.methodsCard}>
              <Text style={styles.methodsTitle}>Pagamenti abilitati al cashback</Text>
              <View style={styles.methodsList}>
                {settings.eligible_payment_methods.map((m: string) => (
                  <View key={m} style={[styles.methodChip, { borderColor: TIER_CONFIG[tier].accent + '40' }]}>
                    <Ionicons
                      name={m === 'stripe' ? 'card-outline' : m === 'apple_pay' ? 'logo-apple' : 'logo-google'}
                      size={14} color={TIER_CONFIG[tier].accent}
                    />
                    <Text style={[styles.methodChipText, { color: TIER_CONFIG[tier].accent }]}>
                      {m === 'stripe' ? 'Carta / Stripe' : m === 'apple_pay' ? 'Apple Pay' : 'Google Pay'}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          )}
        </ScrollView>
      )}
    </View>
  );
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingBottom: 16, gap: 12 },
  backBtn: { padding: 4 },
  historyBtn: { marginLeft: 'auto', padding: 4 },
  headerTitle: { fontSize: 20, fontFamily: 'Inter_700Bold', color: colors.text, flex: 1 },
  scroll: { flex: 1 },
  centerContent: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40, gap: 16 },
  emptyTitle: { fontSize: 18, fontFamily: 'Inter_600SemiBold', color: colors.text, textAlign: 'center' },
  emptySubtitle: { fontSize: 14, fontFamily: 'Inter_400Regular', color: colors.textSecondary, textAlign: 'center', lineHeight: 21 },
  loginBtn: { backgroundColor: colors.accent, paddingHorizontal: 32, paddingVertical: 14, borderRadius: 14, marginTop: 8 },
  loginBtnText: { fontSize: 15, fontFamily: 'Inter_600SemiBold', color: '#fff' },

  cardContainer: { alignItems: 'center', marginHorizontal: 20, marginTop: 8, marginBottom: 20 },
  cardGradient: {
    width: CARD_W,
    height: CARD_H,
    borderRadius: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.5,
    shadowRadius: 20,
    elevation: 20,
  },
  cardFront: { flex: 1, padding: 22, justifyContent: 'space-between' },
  cardBack: { flex: 1, overflow: 'hidden', borderRadius: 20 },
  cardTopRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  cardBrandLabel: { fontSize: 15, fontFamily: 'Inter_700Bold', color: '#fff', letterSpacing: 0.5 },
  cardBrandSub: { fontSize: 10, fontFamily: 'Inter_500Medium', letterSpacing: 1, marginTop: 1 },
  tierBadge: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 3,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  tierBadgeText: { fontSize: 9, fontFamily: 'Inter_700Bold', letterSpacing: 1 },
  cardChipRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  cardNumber: { fontSize: 17, fontFamily: 'Inter_500Medium', color: 'rgba(255,255,255,0.85)', letterSpacing: 2, marginTop: 4 },
  cardBottomRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  cardHolderLabel: { fontSize: 8, fontFamily: 'Inter_500Medium', color: 'rgba(255,255,255,0.45)', letterSpacing: 1.5, marginBottom: 2 },
  cardHolderName: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: 'rgba(255,255,255,0.9)', letterSpacing: 0.5 },
  cardPointsValue: { fontSize: 20, fontFamily: 'Inter_700Bold' },
  cardTapHint: { flexDirection: 'row', alignItems: 'center', gap: 4, position: 'absolute', bottom: 10, right: 14 },
  cardTapHintText: { fontSize: 9, color: 'rgba(255,255,255,0.3)', fontFamily: 'Inter_400Regular' },

  magneticStripe: { height: 44, backgroundColor: '#111', marginTop: 28, width: '100%' },
  cardBackContent: { paddingHorizontal: 22, paddingTop: 16, flex: 1 },
  cardBackRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  cardBackLabel: { fontSize: 11, fontFamily: 'Inter_600SemiBold', letterSpacing: 0.5 },
  cardBackValue: { fontSize: 28, fontFamily: 'Inter_700Bold', marginBottom: 12 },
  cardBackDivider: { height: 1, width: '100%', marginBottom: 12 },
  cardBackSmall: { flex: 1, fontSize: 12, color: 'rgba(255,255,255,0.55)', fontFamily: 'Inter_400Regular' },
  cardBackSmallBold: { fontSize: 14, fontFamily: 'Inter_700Bold' },
  cardBackPending: { fontSize: 11, color: 'rgba(255,255,255,0.45)', fontFamily: 'Inter_400Regular', marginTop: 10 },
  cardBackBrand: { position: 'absolute', bottom: 16, right: 22 },

  suspendedBanner: {
    marginHorizontal: 20,
    marginBottom: 12,
    backgroundColor: '#FF950020',
    borderRadius: 10,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: '#FF950040',
  },
  suspendedText: { fontSize: 13, fontFamily: 'Inter_500Medium', color: '#FF9500' },

  progressSection: { marginHorizontal: 20, marginBottom: 16 },
  progressBarBg: { height: 4, backgroundColor: colors.border, borderRadius: 2, overflow: 'hidden', marginBottom: 6 },
  progressBarFill: { height: 4, borderRadius: 2 },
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
  statValue: { fontSize: 15, fontFamily: 'Inter_700Bold', color: colors.text, marginBottom: 2 },
  statLabel: { fontSize: 10, fontFamily: 'Inter_400Regular', color: colors.textSecondary, textAlign: 'center' },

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

  historyCard: { marginHorizontal: 20, backgroundColor: colors.card, borderRadius: 16, padding: 20, marginBottom: 16 },
  historyHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  sectionTitle: { fontSize: 16, fontFamily: 'Inter_700Bold', color: colors.text },
  seeAll: { fontSize: 13, fontFamily: 'Inter_600SemiBold', color: colors.accent },
  txRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.border },
  txIcon: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  txInfo: { flex: 1 },
  txDesc: { fontSize: 13, fontFamily: 'Inter_500Medium', color: colors.text, marginBottom: 2 },
  txMeta: { fontSize: 11, fontFamily: 'Inter_400Regular', color: colors.textTertiary },
  txPoints: { fontSize: 14, fontFamily: 'Inter_700Bold' },

  methodsCard: { marginHorizontal: 20, backgroundColor: colors.card, borderRadius: 16, padding: 16, marginBottom: 16 },
  methodsTitle: { fontSize: 13, fontFamily: 'Inter_600SemiBold', color: colors.textSecondary, marginBottom: 10 },
  methodsList: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  methodChip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 6 },
  methodChipText: { fontSize: 12, fontFamily: 'Inter_500Medium' },

  previewCard: { width: CARD_W, height: CARD_H, borderRadius: 20 },
  activationHero: { alignItems: 'center', marginHorizontal: 20, marginTop: 8, marginBottom: 0, position: 'relative' },
  blurOverlay: {
    position: 'absolute',
    top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 20,
  },
  blurTitle: { fontSize: 18, fontFamily: 'Inter_700Bold', color: '#fff', textAlign: 'center' },
  blurSub: { fontSize: 13, fontFamily: 'Inter_400Regular', color: 'rgba(255,255,255,0.7)', textAlign: 'center' },

  activationBody: { padding: 20 },
  activationTitle: { fontSize: 20, fontFamily: 'Inter_700Bold', color: colors.text, marginBottom: 20 },

  benefitRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 14, marginBottom: 20 },
  benefitIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  benefitText: { flex: 1 },
  benefitTitle: { fontSize: 15, fontFamily: 'Inter_600SemiBold', color: colors.text, marginBottom: 3 },
  benefitDesc: { fontSize: 13, fontFamily: 'Inter_400Regular', color: colors.textSecondary, lineHeight: 19 },

  eligibleMethods: { backgroundColor: colors.card, borderRadius: 12, padding: 14, marginBottom: 20 },
  eligibleTitle: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: colors.textSecondary, marginBottom: 10, letterSpacing: 0.5 },
  eligibleList: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  eligibleChip: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.cardElevated || colors.card, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 6 },
  eligibleChipText: { fontSize: 12, fontFamily: 'Inter_500Medium', color: colors.text },

  activateBtn: {
    backgroundColor: '#EE3124',
    borderRadius: 16,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginTop: 8,
    marginBottom: 10,
  },
  activateBtnText: { fontSize: 16, fontFamily: 'Inter_700Bold', color: '#fff' },
  activateSub: { fontSize: 12, fontFamily: 'Inter_400Regular', color: colors.textTertiary, textAlign: 'center' },
});
