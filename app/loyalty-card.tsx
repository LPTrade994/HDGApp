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
    label: 'Bronzo',
    icon: 'trophy-outline' as const,
    perks: 'Cashback base su ogni ordine',
  },
  Argento: {
    gradient: ['#2a2a2e', '#0d0d12', '#080810'] as const,
    accent: '#C0C0C0',
    chipColor: '#A8A8B0',
    nextAt: 2000,
    label: 'Argento',
    icon: 'trophy-outline' as const,
    perks: 'Priorità nel supporto clienti',
  },
  Oro: {
    gradient: ['#2e2400', '#1a1200', '#0a0800'] as const,
    accent: '#FFD700',
    chipColor: '#FFD700',
    nextAt: 5000,
    label: 'Oro',
    icon: 'trophy' as const,
    perks: 'Accesso anticipato a offerte esclusive',
  },
  Platino: {
    gradient: ['#1a1a2e', '#0a0a1a', '#050510'] as const,
    accent: '#E8E8FF',
    chipColor: '#C8C8E8',
    nextAt: null,
    label: 'Platino',
    icon: 'trophy' as const,
    perks: 'Vantaggi VIP e offerte dedicate',
  },
};

const TIER_ORDER = ['Bronzo', 'Argento', 'Oro', 'Platino'] as const;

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
          style={[cardStyles.cardGradient, { shadowColor: cfg.accent }]}
        >
          <View style={cardStyles.cardFront}>
            <View style={cardStyles.cardTopRow}>
              <View>
                <Text style={cardStyles.cardBrandLabel}>HDGaming</Text>
                <Text style={[cardStyles.cardBrandSub, { color: cfg.accent }]}>Cashback Card</Text>
              </View>
              <View style={[cardStyles.tierBadge, { borderColor: cfg.accent }]}>
                <Ionicons name={cfg.icon} size={11} color={cfg.accent} />
                <Text style={[cardStyles.tierBadgeText, { color: cfg.accent }]}>{tier.toUpperCase()}</Text>
              </View>
            </View>

            <View style={cardStyles.cardChipRow}>
              <ChipIcon color={cfg.chipColor} />
              <View style={{ marginLeft: 10, opacity: 0.6 }}>
                <View style={{ flexDirection: 'row', gap: 3 }}>
                  {[0, 1, 2].map(i => (
                    <View key={i} style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: cfg.accent, opacity: i === 2 ? 0.5 : 0.3 }} />
                  ))}
                </View>
              </View>
            </View>

            <Text style={cardStyles.cardNumber}>{maskCardNumber(cardNumber)}</Text>

            <View style={cardStyles.cardBottomRow}>
              <View>
                <Text style={cardStyles.cardHolderLabel}>TITOLARE</Text>
                <Text style={cardStyles.cardHolderName}>{holderName.toUpperCase()}</Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={cardStyles.cardHolderLabel}>CASHBACK</Text>
                <Text style={[cardStyles.cardPointsValue, { color: cfg.accent }]}>{cashbackPct}%</Text>
              </View>
            </View>

            <View style={cardStyles.cardTapHint}>
              <Ionicons name="sync-outline" size={10} color="rgba(255,255,255,0.35)" />
              <Text style={cardStyles.cardTapHintText}>tocca per girare</Text>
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
          style={cardStyles.cardGradient}
        >
          <View style={cardStyles.cardBack}>
            <View style={cardStyles.magneticStripe} />
            <View style={cardStyles.cardBackContent}>
              <View style={cardStyles.cardBackRow}>
                <Ionicons name="wallet-outline" size={14} color={cfg.accent} />
                <Text style={[cardStyles.cardBackLabel, { color: cfg.accent }]}>Cashback totale guadagnato</Text>
              </View>
              <Text style={[cardStyles.cardBackValue, { color: '#fff' }]}>€{totalCashback.toFixed(2)}</Text>
              <View style={[cardStyles.cardBackDivider, { backgroundColor: cfg.accent, opacity: 0.2 }]} />
              <View style={cardStyles.cardBackRow}>
                <Text style={cardStyles.cardBackSmall}>Punti accumulati</Text>
                <Text style={[cardStyles.cardBackSmallBold, { color: cfg.accent }]}>{points.toLocaleString('it-IT')} pt</Text>
              </View>
              <View style={[cardStyles.cardBackRow, { marginTop: 8 }]}>
                <Text style={cardStyles.cardBackSmall}>% cashback per ordine</Text>
                <Text style={[cardStyles.cardBackSmallBold, { color: cfg.accent }]}>{cashbackPct}%</Text>
              </View>
              {pendingPoints > 0 && (
                <Text style={cardStyles.cardBackPending}>+{pendingPoints.toLocaleString('it-IT')} punti in attesa di conferma</Text>
              )}
            </View>
            <View style={cardStyles.cardBackBrand}>
              <Text style={[cardStyles.cardBrandLabel, { opacity: 0.4 }]}>HDGaming</Text>
            </View>
          </View>
        </LinearGradient>
      </Animated.View>
    </Pressable>
  );
}

const cardStyles = StyleSheet.create({
  cardGradient: {
    width: CARD_W, height: CARD_H, borderRadius: 20,
    shadowColor: '#000', shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.5, shadowRadius: 20, elevation: 20,
  },
  cardFront: { flex: 1, padding: 22, justifyContent: 'space-between' },
  cardBack: { flex: 1, overflow: 'hidden', borderRadius: 20 },
  cardTopRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  cardBrandLabel: { fontSize: 15, fontFamily: 'Inter_700Bold', color: '#fff', letterSpacing: 0.5 },
  cardBrandSub: { fontSize: 10, fontFamily: 'Inter_500Medium', letterSpacing: 1, marginTop: 1 },
  tierBadge: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 3, flexDirection: 'row', alignItems: 'center', gap: 4 },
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
});

const CALC_AMOUNTS = [100, 300, 500, 1000];

function ActivationScreen({ settings, onSubscribe, isSubscribing }: any) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [selectedAmount, setSelectedAmount] = useState(500);
  const cashbackPct = settings?.cashback_percentage || 2;
  const pointsPerEuro = settings?.points_per_euro || 10;
  const cashbackEarned = (selectedAmount * cashbackPct / 100);
  const pointsEarned = selectedAmount * pointsPerEuro;

  const eligibleMethods: string[] = settings?.eligible_payment_methods || [];
  const showMethods = eligibleMethods.length > 0 && !eligibleMethods.includes('all');

  const BENEFITS = [
    { icon: 'flash-outline' as const, title: 'Automatico', desc: 'Accumula cashback senza fare nulla ad ogni acquisto qualificante' },
    { icon: 'gift-outline' as const, title: 'Riscattabile', desc: 'Converti i punti in codici sconto da usare al checkout quando vuoi' },
    { icon: 'trending-up-outline' as const, title: 'Livelli VIP', desc: 'Scala da Bronzo a Platino e sblocca vantaggi sempre più esclusivi' },
    { icon: 'lock-open-outline' as const, title: 'Sempre gratis', desc: 'Zero costi, zero abbonamenti. Aperta a tutti i clienti HDGaming' },
  ];

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={{ paddingBottom: 56 }} showsVerticalScrollIndicator={false}>
      <LinearGradient
        colors={['#1a0000', '#100000', '#050000']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.hero}
      >
        <View style={styles.heroBadge}>
          <Ionicons name="card-outline" size={14} color="#EE3124" />
          <Text style={styles.heroBadgeText}>HDGAMING CASHBACK CARD</Text>
        </View>

        <View style={styles.heroPctWrap}>
          <Text style={styles.heroPct}>{cashbackPct}%</Text>
          <Text style={styles.heroPctSub}>di cashback su ogni ordine</Text>
        </View>

        <View style={styles.calcCard}>
          <Text style={styles.calcTitle}>CALCOLA IL TUO CASHBACK</Text>
          <View style={styles.calcAmounts}>
            {CALC_AMOUNTS.map(amt => (
              <Pressable
                key={amt}
                style={[styles.calcChip, selectedAmount === amt && styles.calcChipActive]}
                onPress={() => setSelectedAmount(amt)}
              >
                <Text style={[styles.calcChipText, selectedAmount === amt && styles.calcChipTextActive]}>
                  €{amt >= 1000 ? '1.000' : amt}
                </Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.calcResultRow}>
            <View style={styles.calcResultBox}>
              <Text style={styles.calcResultLabel}>Cashback</Text>
              <Text style={styles.calcResultValue}>€{cashbackEarned.toFixed(2)}</Text>
            </View>
            <View style={styles.calcResultDivider} />
            <View style={styles.calcResultBox}>
              <Text style={styles.calcResultLabel}>Punti guadagnati</Text>
              <Text style={styles.calcResultValue}>{pointsEarned.toLocaleString('it-IT')} pt</Text>
            </View>
          </View>
        </View>
      </LinearGradient>

      <View style={styles.benefitsSection}>
        <Text style={styles.benefitsSectionTitle}>Perché attivare la carta</Text>
        <View style={styles.benefitsGrid}>
          {BENEFITS.map((b, i) => (
            <View key={i} style={styles.benefitCell}>
              <View style={styles.benefitCellIcon}>
                <Ionicons name={b.icon} size={22} color={colors.accent} />
              </View>
              <Text style={styles.benefitCellTitle}>{b.title}</Text>
              <Text style={styles.benefitCellDesc}>{b.desc}</Text>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.tierPreviewSection}>
        <Text style={styles.tierPreviewTitle}>I livelli fedeltà</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingHorizontal: 20 }}>
          {TIER_ORDER.map(t => {
            const cfg = TIER_CONFIG[t];
            return (
              <LinearGradient key={t} colors={cfg.gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.tierCard}>
                <Ionicons name={cfg.icon} size={20} color={cfg.accent} />
                <Text style={[styles.tierCardName, { color: cfg.accent }]}>{t}</Text>
                <Text style={styles.tierCardPerk}>{cfg.perks}</Text>
                {cfg.nextAt && <Text style={styles.tierCardThresh}>da {cfg.nextAt.toLocaleString('it-IT')} pt</Text>}
                {!cfg.nextAt && <Text style={[styles.tierCardThresh, { color: cfg.accent }]}>Livello massimo</Text>}
              </LinearGradient>
            );
          })}
        </ScrollView>
      </View>

      {showMethods && (
        <View style={styles.methodsSection}>
          <Text style={styles.methodsLabel}>Cashback attivo con</Text>
          <View style={styles.methodsList}>
            {eligibleMethods.map((m: string) => (
              <View key={m} style={styles.methodChip}>
                <Ionicons
                  name={m === 'stripe' ? 'card-outline' : m === 'apple_pay' ? 'logo-apple' : 'logo-google'}
                  size={14} color={colors.textSecondary}
                />
                <Text style={styles.methodChipText}>
                  {m === 'stripe' ? 'Carta / Stripe' : m === 'apple_pay' ? 'Apple Pay' : 'Google Pay'}
                </Text>
              </View>
            ))}
          </View>
        </View>
      )}

      <View style={styles.ctaSection}>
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
        <Text style={styles.activateSub}>Gratis · Nessun abbonamento · Attivazione istantanea</Text>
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
  const euroPerPoint = settings?.euro_per_point || 0.01;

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

  const tierIdx = TIER_ORDER.indexOf(tier);
  const nextTierKey = tierIdx < TIER_ORDER.length - 1 ? TIER_ORDER[tierIdx + 1] : null;
  const points = card.points || 0;
  const totalCashback = card.total_cashback_earned || 0;
  const cashbackPct = settings.cashback_percentage || 2;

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
              points={points}
              pendingPoints={card.pending_points || 0}
              totalCashback={totalCashback}
              cashbackPct={cashbackPct}
              isFlipped={isFlipped}
              onFlip={() => setIsFlipped(f => !f)}
            />
          </View>

          <LinearGradient
            colors={['#1a0000', '#0d0000', '#050000']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.cashbackHero}
          >
            <View style={styles.cashbackHeroLeft}>
              <Text style={styles.cashbackHeroLabel}>Cashback totale guadagnato</Text>
              <Text style={styles.cashbackHeroValue}>€{totalCashback.toFixed(2)}</Text>
              <Text style={styles.cashbackHeroSub}>{cashbackPct}% su ogni ordine qualificante</Text>
            </View>
            <View style={styles.cashbackHeroRight}>
              <Ionicons name="wallet-outline" size={52} color="#EE3124" style={{ opacity: 0.18 }} />
            </View>
          </LinearGradient>

          <View style={styles.statsRow}>
            <View style={styles.statBox}>
              <Text style={styles.statValue}>{points.toLocaleString('it-IT')}</Text>
              <Text style={styles.statLabel}>Punti disponibili</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statBox}>
              <Text style={styles.statValue}>€{(points * euroPerPoint).toFixed(2)}</Text>
              <Text style={styles.statLabel}>Valore punti</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statBox}>
              <Text style={[styles.statValue, { color: TIER_CONFIG[tier].accent }]}>{tier}</Text>
              <Text style={styles.statLabel}>Livello</Text>
            </View>
          </View>

          {nextTierKey && card.next_level_threshold && (
            <View style={styles.tierProgressCard}>
              <View style={styles.tierProgressHeader}>
                <View style={styles.tierProgressBadge}>
                  <Ionicons name={TIER_CONFIG[nextTierKey].icon} size={14} color={TIER_CONFIG[nextTierKey].accent} />
                  <Text style={[styles.tierProgressBadgeText, { color: TIER_CONFIG[nextTierKey].accent }]}>
                    Prossimo livello: {nextTierKey}
                  </Text>
                </View>
                <Text style={styles.tierProgressPts}>
                  {(card.next_level_threshold - points).toLocaleString('it-IT')} pt ancora
                </Text>
              </View>
              <View style={styles.progressBarBg}>
                <View style={[styles.progressBarFill, {
                  width: `${Math.min(card.progress_to_next || 0, 100)}%`,
                  backgroundColor: TIER_CONFIG[nextTierKey].accent,
                }]} />
              </View>
              <Text style={styles.tierProgressPerk}>
                Sblocchi: {TIER_CONFIG[nextTierKey].perks}
              </Text>
            </View>
          )}

          {points >= (settings.min_points_redeem || 500) ? (
            <Pressable style={styles.redeemBtn} onPress={() => router.push('/redeem-points' as any)}>
              <Ionicons name="gift-outline" size={20} color="#fff" />
              <Text style={styles.redeemBtnText}>Riscatta {points.toLocaleString('it-IT')} punti → €{(points * euroPerPoint).toFixed(2)}</Text>
              <Ionicons name="chevron-forward" size={18} color="#fff" />
            </Pressable>
          ) : (
            <View style={styles.redeemInfoBox}>
              <Ionicons name="information-circle-outline" size={18} color={colors.textSecondary} />
              <Text style={styles.redeemInfoText}>
                Ti mancano{' '}
                <Text style={{ fontFamily: 'Inter_600SemiBold', color: colors.text }}>
                  {((settings.min_points_redeem || 500) - points).toLocaleString('it-IT')} punti
                </Text>
                {' '}per il prossimo riscatto
              </Text>
            </View>
          )}

          {card.recent_transactions && card.recent_transactions.length > 0 && (
            <View style={styles.historyCard}>
              <View style={styles.historyHeader}>
                <Text style={styles.sectionTitle}>Ultime transazioni</Text>
                <Pressable onPress={() => router.push('/loyalty-history' as any)}>
                  <Text style={styles.seeAll}>Vedi tutte</Text>
                </Pressable>
              </View>
              {card.recent_transactions.map((tx: any) => {
                const isPositive = tx.points > 0;
                const isConfirmed = tx.status === 'confirmed';
                const isCancelled = tx.status === 'cancelled';
                const eurValue = Math.abs(tx.points) * euroPerPoint;
                const iconName = tx.type === 'earn' ? 'cart-outline'
                  : tx.type === 'redeem' ? 'gift-outline'
                  : tx.type === 'manual' ? 'create-outline'
                  : 'time-outline';
                const iconColor = isCancelled ? colors.textTertiary : isPositive ? colors.success : colors.accent;
                return (
                  <View key={tx.id} style={styles.txRow}>
                    <View style={[styles.txIcon, { backgroundColor: isCancelled ? colors.border : isPositive ? colors.success + '18' : colors.accent + '18' }]}>
                      <Ionicons name={iconName} size={16} color={iconColor} />
                    </View>
                    <View style={styles.txInfo}>
                      <Text style={[styles.txDesc, isCancelled && { color: colors.textTertiary }]}>
                        {getTypeLabel(tx.type)}
                        {tx.order_id ? ` #${tx.order_id}` : ''}
                      </Text>
                      <Text style={styles.txMeta}>
                        {getStatusLabel(tx.status)} · {formatDate(tx.created_at)}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={[styles.txPoints, { color: isCancelled ? colors.textTertiary : iconColor }]}>
                        {isPositive ? '+' : ''}{tx.points} pt
                      </Text>
                      {isConfirmed && isPositive && (
                        <Text style={styles.txEur}>≈ €{eurValue.toFixed(2)}</Text>
                      )}
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          {settings?.eligible_payment_methods && !settings.eligible_payment_methods.includes('all') && (
            <View style={styles.methodsCard}>
              <Text style={styles.methodsTitle}>Metodi abilitati al cashback</Text>
              <View style={styles.methodsList}>
                {settings.eligible_payment_methods.map((m: string) => (
                  <View key={m} style={[styles.methodChip, { borderColor: TIER_CONFIG[tier].accent + '50' }]}>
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

  suspendedBanner: {
    marginHorizontal: 20, marginBottom: 12,
    backgroundColor: '#FF950020', borderRadius: 10, padding: 12,
    flexDirection: 'row', alignItems: 'center', gap: 8,
    borderWidth: 1, borderColor: '#FF950040',
  },
  suspendedText: { fontSize: 13, fontFamily: 'Inter_500Medium', color: '#FF9500' },

  cashbackHero: {
    marginHorizontal: 20, borderRadius: 20, padding: 20,
    flexDirection: 'row', alignItems: 'center', marginBottom: 16,
    borderWidth: 1, borderColor: '#EE312420',
  },
  cashbackHeroLeft: { flex: 1 },
  cashbackHeroLabel: { fontSize: 11, fontFamily: 'Inter_500Medium', color: 'rgba(255,255,255,0.45)', letterSpacing: 1, marginBottom: 4 },
  cashbackHeroValue: { fontSize: 36, fontFamily: 'Inter_700Bold', color: '#fff', marginBottom: 4 },
  cashbackHeroSub: { fontSize: 12, fontFamily: 'Inter_400Regular', color: 'rgba(255,255,255,0.4)' },
  cashbackHeroRight: { paddingLeft: 16 },

  statsRow: {
    flexDirection: 'row', marginHorizontal: 20,
    backgroundColor: colors.card, borderRadius: 16,
    marginBottom: 16, padding: 16,
    borderWidth: 1, borderColor: colors.border,
  },
  statBox: { flex: 1, alignItems: 'center' },
  statDivider: { width: 1, backgroundColor: colors.border, marginVertical: 4 },
  statValue: { fontSize: 16, fontFamily: 'Inter_700Bold', color: colors.text, marginBottom: 2 },
  statLabel: { fontSize: 10, fontFamily: 'Inter_400Regular', color: colors.textSecondary, textAlign: 'center' },

  tierProgressCard: {
    marginHorizontal: 20, backgroundColor: colors.card,
    borderRadius: 16, padding: 16, marginBottom: 16,
    borderWidth: 1, borderColor: colors.border,
  },
  tierProgressHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  tierProgressBadge: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tierProgressBadgeText: { fontSize: 13, fontFamily: 'Inter_600SemiBold' },
  tierProgressPts: { fontSize: 12, fontFamily: 'Inter_400Regular', color: colors.textSecondary },
  progressBarBg: { height: 5, backgroundColor: colors.border, borderRadius: 3, overflow: 'hidden', marginBottom: 8 },
  progressBarFill: { height: 5, borderRadius: 3 },
  tierProgressPerk: { fontSize: 12, fontFamily: 'Inter_400Regular', color: colors.textSecondary },

  redeemBtn: {
    marginHorizontal: 20, backgroundColor: colors.accent,
    borderRadius: 16, padding: 18,
    flexDirection: 'row', alignItems: 'center',
    justifyContent: 'center', gap: 8, marginBottom: 16,
  },
  redeemBtnText: { fontSize: 14, fontFamily: 'Inter_700Bold', color: '#fff', flex: 1, textAlign: 'center' },
  redeemInfoBox: {
    marginHorizontal: 20, backgroundColor: colors.card,
    borderRadius: 12, padding: 14,
    flexDirection: 'row', alignItems: 'flex-start',
    gap: 10, marginBottom: 16,
    borderWidth: 1, borderColor: colors.border,
  },
  redeemInfoText: { flex: 1, fontSize: 13, fontFamily: 'Inter_400Regular', color: colors.textSecondary, lineHeight: 19 },

  historyCard: { marginHorizontal: 20, backgroundColor: colors.card, borderRadius: 16, padding: 20, marginBottom: 16, borderWidth: 1, borderColor: colors.border },
  historyHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  sectionTitle: { fontSize: 16, fontFamily: 'Inter_700Bold', color: colors.text },
  seeAll: { fontSize: 13, fontFamily: 'Inter_600SemiBold', color: colors.accent },
  txRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.border },
  txIcon: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  txInfo: { flex: 1 },
  txDesc: { fontSize: 13, fontFamily: 'Inter_500Medium', color: colors.text, marginBottom: 2 },
  txMeta: { fontSize: 11, fontFamily: 'Inter_400Regular', color: colors.textTertiary },
  txPoints: { fontSize: 14, fontFamily: 'Inter_700Bold' },
  txEur: { fontSize: 11, fontFamily: 'Inter_400Regular', color: colors.textTertiary, marginTop: 1 },

  methodsCard: { marginHorizontal: 20, backgroundColor: colors.card, borderRadius: 16, padding: 16, marginBottom: 16, borderWidth: 1, borderColor: colors.border },
  methodsTitle: { fontSize: 13, fontFamily: 'Inter_600SemiBold', color: colors.textSecondary, marginBottom: 10 },
  methodsList: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  methodChip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 6, borderColor: colors.border },
  methodChipText: { fontSize: 12, fontFamily: 'Inter_500Medium', color: colors.textSecondary },

  hero: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 28 },
  heroBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    marginBottom: 20, alignSelf: 'flex-start',
    backgroundColor: '#EE312415', paddingHorizontal: 12,
    paddingVertical: 5, borderRadius: 20,
    borderWidth: 1, borderColor: '#EE312430',
  },
  heroBadgeText: { fontSize: 10, fontFamily: 'Inter_700Bold', color: '#EE3124', letterSpacing: 1 },
  heroPctWrap: { alignItems: 'flex-start', marginBottom: 24 },
  heroPct: { fontSize: 80, fontFamily: 'Inter_700Bold', color: '#fff', lineHeight: 84 },
  heroPctSub: { fontSize: 16, fontFamily: 'Inter_400Regular', color: 'rgba(255,255,255,0.5)', marginTop: 2 },

  calcCard: {
    backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 16,
    padding: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)',
  },
  calcTitle: { fontSize: 10, fontFamily: 'Inter_700Bold', color: 'rgba(255,255,255,0.35)', letterSpacing: 1.5, marginBottom: 12 },
  calcAmounts: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  calcChip: {
    flex: 1, paddingVertical: 9, borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', alignItems: 'center',
  },
  calcChipActive: { backgroundColor: '#EE3124', borderColor: '#EE3124' },
  calcChipText: { fontSize: 13, fontFamily: 'Inter_600SemiBold', color: 'rgba(255,255,255,0.55)' },
  calcChipTextActive: { color: '#fff' },
  calcResultRow: { flexDirection: 'row', gap: 12 },
  calcResultBox: { flex: 1, backgroundColor: 'rgba(255,255,255,0.04)', borderRadius: 12, padding: 12 },
  calcResultDivider: { width: 1, backgroundColor: 'rgba(255,255,255,0.08)' },
  calcResultLabel: { fontSize: 10, fontFamily: 'Inter_500Medium', color: 'rgba(255,255,255,0.35)', marginBottom: 4 },
  calcResultValue: { fontSize: 18, fontFamily: 'Inter_700Bold', color: '#fff' },

  benefitsSection: { paddingTop: 28, paddingHorizontal: 20, paddingBottom: 4 },
  benefitsSectionTitle: { fontSize: 18, fontFamily: 'Inter_700Bold', color: colors.text, marginBottom: 16 },
  benefitsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  benefitCell: {
    width: (SCREEN_W - 52) / 2, backgroundColor: colors.card,
    borderRadius: 16, padding: 16,
    borderWidth: 1, borderColor: colors.border,
  },
  benefitCellIcon: {
    width: 40, height: 40, borderRadius: 12,
    backgroundColor: colors.accentLight,
    alignItems: 'center', justifyContent: 'center', marginBottom: 10,
  },
  benefitCellTitle: { fontSize: 14, fontFamily: 'Inter_700Bold', color: colors.text, marginBottom: 5 },
  benefitCellDesc: { fontSize: 12, fontFamily: 'Inter_400Regular', color: colors.textSecondary, lineHeight: 17 },

  tierPreviewSection: { paddingTop: 24, paddingBottom: 4 },
  tierPreviewTitle: { fontSize: 18, fontFamily: 'Inter_700Bold', color: colors.text, marginBottom: 12, paddingHorizontal: 20 },
  tierCard: {
    width: 140, borderRadius: 16, padding: 14,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)', gap: 4,
  },
  tierCardName: { fontSize: 15, fontFamily: 'Inter_700Bold', marginTop: 4 },
  tierCardPerk: { fontSize: 11, fontFamily: 'Inter_400Regular', color: 'rgba(255,255,255,0.4)', lineHeight: 15, marginTop: 2 },
  tierCardThresh: { fontSize: 10, fontFamily: 'Inter_600SemiBold', color: 'rgba(255,255,255,0.3)', marginTop: 6 },

  methodsSection: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 4 },
  methodsLabel: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: colors.textSecondary, marginBottom: 10, letterSpacing: 0.5 },

  ctaSection: { paddingHorizontal: 20, paddingTop: 24 },
  activateBtn: {
    backgroundColor: colors.accent, borderRadius: 16, padding: 18,
    flexDirection: 'row', alignItems: 'center',
    justifyContent: 'center', gap: 10, marginBottom: 10,
  },
  activateBtnText: { fontSize: 16, fontFamily: 'Inter_700Bold', color: '#fff' },
  activateSub: { fontSize: 12, fontFamily: 'Inter_400Regular', color: colors.textSecondary, textAlign: 'center' },
});
