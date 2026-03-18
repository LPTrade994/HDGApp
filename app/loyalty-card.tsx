import {
  StyleSheet, Text, View, ScrollView, Pressable, ActivityIndicator,
  Platform, Animated, Dimensions
} from 'react-native';
import { useMemo, useCallback, useRef, useState, useEffect } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { getQueryFn, apiRequest } from '@/lib/query-client';
import { ThemeColors } from '@/constants/colors';
import { RefreshControl } from 'react-native';
import LoyaltyTutorial from '@/components/LoyaltyTutorial';

const TUTORIAL_STORAGE_KEY = 'hdgaming_plus_tutorial_seen';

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
    perks: 'Accumula punti su ogni acquisto',
    multiplier: '1x',
  },
  Argento: {
    gradient: ['#2a2a2e', '#0d0d12', '#080810'] as const,
    accent: '#C0C0C0',
    chipColor: '#A8A8B0',
    nextAt: 2000,
    label: 'Argento',
    icon: 'trophy-outline' as const,
    perks: 'Priorità nel supporto + 20% punti extra',
    multiplier: '1.2x',
  },
  Oro: {
    gradient: ['#2e2400', '#1a1200', '#0a0800'] as const,
    accent: '#FFD700',
    chipColor: '#FFD700',
    nextAt: 5000,
    label: 'Oro',
    icon: 'trophy' as const,
    perks: 'Accesso anticipato alle offerte + 50% punti extra',
    multiplier: '1.5x',
  },
  Platino: {
    gradient: ['#1a1a2e', '#0a0a1a', '#050510'] as const,
    accent: '#E8E8FF',
    chipColor: '#C8C8E8',
    nextAt: null,
    label: 'Platino',
    icon: 'trophy' as const,
    perks: 'Vantaggi VIP, offerte dedicate e punti raddoppiati',
    multiplier: '2x',
  },
};

const TIER_ORDER = ['Bronzo', 'Argento', 'Oro', 'Platino'] as const;

function formatCardNumber(num: string): string {
  if (num && num.startsWith('HD') && num.length >= 4) {
    return `HD-${num.slice(2)}`;
  }
  return num || 'HD-0000';
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('it-IT', { day: '2-digit', month: 'short', year: 'numeric' });
}

function getTypeLabel(type: string): string {
  switch (type) {
    case 'earn': return 'Acquisto';
    case 'redeem': return 'Riscatto';
    case 'expire': return 'Scaduto';
    case 'manual': return 'Bonus';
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
  tier, cardNumber, holderName, points, pendingPoints, isFlipped, onFlip
}: {
  tier: keyof typeof TIER_CONFIG;
  cardNumber: string;
  holderName: string;
  points: number;
  pendingPoints: number;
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
                <Text style={[cardStyles.cardBrandSub, { color: cfg.accent }]}>Plus</Text>
              </View>
              <View style={[cardStyles.tierBadge, { borderColor: cfg.accent }]}>
                <Ionicons name={cfg.icon} size={11} color={cfg.accent} />
                <Text style={[cardStyles.tierBadgeText, { color: cfg.accent }]}>{tier.toUpperCase()}</Text>
              </View>
            </View>

            <View style={cardStyles.cardCodeSection}>
              <Text style={cardStyles.cardCodeLabel}>CODICE MEMBRO</Text>
              <Text style={cardStyles.cardNumber}>{formatCardNumber(cardNumber)}</Text>
            </View>

            <View style={cardStyles.cardBottomRow}>
              <View>
                <Text style={cardStyles.cardHolderLabel}>TITOLARE</Text>
                <Text style={cardStyles.cardHolderName}>{holderName.toUpperCase()}</Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={cardStyles.cardHolderLabel}>PUNTI</Text>
                <Text style={[cardStyles.cardPointsValue, { color: cfg.accent }]}>{points.toLocaleString('it-IT')}</Text>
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
                <Ionicons name="star-outline" size={14} color={cfg.accent} />
                <Text style={[cardStyles.cardBackLabel, { color: cfg.accent }]}>Punti disponibili</Text>
              </View>
              <Text style={[cardStyles.cardBackValue, { color: '#fff' }]}>{points.toLocaleString('it-IT')} pt</Text>
              <View style={[cardStyles.cardBackDivider, { backgroundColor: cfg.accent, opacity: 0.2 }]} />
              <View style={cardStyles.cardBackRow}>
                <Text style={cardStyles.cardBackSmall}>Livello</Text>
                <Text style={[cardStyles.cardBackSmallBold, { color: cfg.accent }]}>{tier} · {cfg.multiplier} punti</Text>
              </View>
              <View style={[cardStyles.cardBackRow, { marginTop: 8 }]}>
                <Text style={cardStyles.cardBackSmall}>Vantaggi</Text>
                <Text style={[cardStyles.cardBackSmallBold, { color: cfg.accent, flex: 1, textAlign: 'right', fontSize: 11 }]}>{cfg.perks}</Text>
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
  cardCodeSection: { marginTop: 12, marginBottom: 4 },
  cardCodeLabel: { fontSize: 8, fontFamily: 'Inter_500Medium', color: 'rgba(255,255,255,0.45)', letterSpacing: 1.5, marginBottom: 4 },
  cardNumber: { fontSize: 26, fontFamily: 'Inter_700Bold', color: 'rgba(255,255,255,0.95)', letterSpacing: 4 },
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
  cardBackSmall: { fontSize: 12, color: 'rgba(255,255,255,0.55)', fontFamily: 'Inter_400Regular' },
  cardBackSmallBold: { fontSize: 14, fontFamily: 'Inter_700Bold' },
  cardBackPending: { fontSize: 11, color: 'rgba(255,255,255,0.45)', fontFamily: 'Inter_400Regular', marginTop: 10 },
  cardBackBrand: { position: 'absolute', bottom: 16, right: 22 },
});

const EARN_METHODS = [
  {
    icon: 'cart-outline' as const,
    title: 'Ogni acquisto',
    desc: '10 pt per ogni €1 speso',
    bonus: false,
  },
  {
    icon: 'gift-outline' as const,
    title: 'Bonus benvenuto',
    desc: '+100 pt all\'attivazione della carta',
    bonus: true,
  },
  {
    icon: 'star-outline' as const,
    title: 'Livello Argento',
    desc: '+20% punti extra su ogni ordine',
    bonus: true,
  },
  {
    icon: 'trophy-outline' as const,
    title: 'Livello Oro',
    desc: '+50% punti extra su ogni ordine',
    bonus: true,
  },
  {
    icon: 'trophy' as const,
    title: 'Livello Platino',
    desc: 'Punti raddoppiati su ogni ordine',
    bonus: true,
  },
];

const CALC_AMOUNTS = [50, 100, 300, 500];

function ActivationScreen({ settings, onSubscribe, isSubscribing }: any) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [selectedAmount, setSelectedAmount] = useState(100);
  const pointsPerEuro = settings?.points_per_euro || 10;
  const euroPerPoint = settings?.euro_per_point || 0.01;
  const pointsEarned = selectedAmount * pointsPerEuro;
  const pointsValue = (pointsEarned * euroPerPoint).toFixed(2);

  const BENEFITS = [
    { icon: 'flash-outline' as const, title: 'Automatico', desc: 'Guadagni punti senza fare nulla ad ogni acquisto qualificante' },
    { icon: 'gift-outline' as const, title: 'Riscattabile', desc: 'Converti i punti in codici sconto da usare al checkout quando vuoi' },
    { icon: 'trending-up-outline' as const, title: 'Livelli VIP', desc: 'Scala da Bronzo a Platino e moltiplica i tuoi punti fino a 2x' },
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
          <Text style={styles.heroBadgeText}>HDGAMING PLUS</Text>
        </View>

        <View style={styles.heroPctWrap}>
          <Text style={styles.heroPct}>+10 pt</Text>
          <Text style={styles.heroPctSub}>per ogni euro speso</Text>
        </View>

        <View style={styles.calcCard}>
          <Text style={styles.calcTitle}>CALCOLA I TUOI PUNTI</Text>
          <View style={styles.calcAmounts}>
            {CALC_AMOUNTS.map(amt => (
              <Pressable
                key={amt}
                style={[styles.calcChip, selectedAmount === amt && styles.calcChipActive]}
                onPress={() => setSelectedAmount(amt)}
              >
                <Text style={[styles.calcChipText, selectedAmount === amt && styles.calcChipTextActive]}>
                  €{amt}
                </Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.calcResultRow}>
            <View style={styles.calcResultBox}>
              <Text style={styles.calcResultLabel}>Punti guadagnati</Text>
              <Text style={styles.calcResultValue}>{pointsEarned.toLocaleString('it-IT')} pt</Text>
            </View>
            <View style={styles.calcResultDivider} />
            <View style={styles.calcResultBox}>
              <Text style={styles.calcResultLabel}>Valore sconto</Text>
              <Text style={styles.calcResultValue}>€{pointsValue}</Text>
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
        <Text style={styles.tierPreviewTitle}>I livelli HDGaming Plus</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingHorizontal: 20 }}>
          {TIER_ORDER.map(t => {
            const cfg = TIER_CONFIG[t];
            return (
              <LinearGradient key={t} colors={cfg.gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.tierCard}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons name={cfg.icon} size={16} color={cfg.accent} />
                  <View style={[styles.multiplierBadge, { borderColor: cfg.accent + '60', backgroundColor: cfg.accent + '15' }]}>
                    <Text style={[styles.multiplierText, { color: cfg.accent }]}>{cfg.multiplier}</Text>
                  </View>
                </View>
                <Text style={[styles.tierCardName, { color: cfg.accent }]}>{t}</Text>
                <Text style={styles.tierCardPerk}>{cfg.perks}</Text>
                {cfg.nextAt && <Text style={styles.tierCardThresh}>da {cfg.nextAt.toLocaleString('it-IT')} pt</Text>}
                {!cfg.nextAt && <Text style={[styles.tierCardThresh, { color: cfg.accent }]}>Livello massimo</Text>}
              </LinearGradient>
            );
          })}
        </ScrollView>
      </View>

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
              <Text style={styles.activateBtnText}>Attiva la tua HDGaming Plus</Text>
            </>
          )}
        </Pressable>
        <Text style={styles.activateSub}>Gratis · +100 pt di benvenuto · Attivazione istantanea</Text>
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
  const [tutorialSeen, setTutorialSeen] = useState<boolean | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(TUTORIAL_STORAGE_KEY).then((val) => {
      setTutorialSeen(val === 'true');
    });
  }, []);

  const handleTutorialDone = useCallback(() => {
    AsyncStorage.setItem(TUTORIAL_STORAGE_KEY, 'true');
    setTutorialSeen(true);
  }, []);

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
          <Text style={styles.headerTitle}>HDGaming Plus</Text>
        </View>
        <View style={styles.centerContent}>
          <Ionicons name="card-outline" size={64} color={colors.textTertiary} />
          <Text style={styles.emptyTitle}>Accedi per vedere la tua carta</Text>
          <Text style={styles.emptySubtitle}>Guadagna punti con ogni acquisto e riscattali in sconti.</Text>
          <Pressable style={styles.loginBtn} onPress={() => router.push('/(auth)/login' as any)}>
            <Text style={styles.loginBtnText}>Accedi</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  if (cardQuery.isLoading || tutorialSeen === null) {
    return (
      <View style={[styles.container, { paddingTop: topPadding }]}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="chevron-back" size={24} color={colors.text} />
          </Pressable>
          <Text style={styles.headerTitle}>HDGaming Plus</Text>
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
          <Text style={styles.headerTitle}>HDGaming Plus</Text>
        </View>
        <View style={styles.centerContent}>
          <Ionicons name="time-outline" size={64} color={colors.textTertiary} />
          <Text style={styles.emptyTitle}>Programma temporaneamente inattivo</Text>
          <Text style={styles.emptySubtitle}>HDGaming Plus sarà disponibile a breve.</Text>
        </View>
      </View>
    );
  }

  const tierIdx = TIER_ORDER.indexOf(tier);
  const nextTierKey = tierIdx < TIER_ORDER.length - 1 ? TIER_ORDER[tierIdx + 1] : null;
  const points = card.points || 0;

  return (
    <View style={[styles.container, { paddingTop: topPadding }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="chevron-back" size={24} color={colors.text} />
        </Pressable>
        <Text style={styles.headerTitle}>HDGaming Plus</Text>
        {card?.subscribed && (
          <Pressable onPress={() => router.push('/loyalty-history' as any)} style={styles.historyBtn}>
            <Ionicons name="time-outline" size={22} color={colors.textSecondary} />
          </Pressable>
        )}
      </View>

      {!card?.subscribed ? (
        !tutorialSeen ? (
          <LoyaltyTutorial
            settings={settings}
            tiers={card?.tiers || []}
            welcomeBonus={card?.welcome_bonus || 100}
            onDone={handleTutorialDone}
          />
        ) : (
          <ActivationScreen
            settings={settings}
            onSubscribe={() => subscribeMutation.mutate()}
            isSubscribing={subscribeMutation.isPending}
          />
        )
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
              cardNumber={card.card_number || 'HD0000'}
              holderName={holderName}
              points={points}
              pendingPoints={card.pending_points || 0}
              isFlipped={isFlipped}
              onFlip={() => setIsFlipped(f => !f)}
            />
          </View>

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
                  <View style={[styles.multiplierBadgeSm, { borderColor: TIER_CONFIG[nextTierKey].accent + '60' }]}>
                    <Text style={[styles.multiplierTextSm, { color: TIER_CONFIG[nextTierKey].accent }]}>{TIER_CONFIG[nextTierKey].multiplier}</Text>
                  </View>
                </View>
                <Text style={styles.tierProgressPts}>
                  {(card.next_level_threshold - card.total_ever_earned).toLocaleString('it-IT')} pt ancora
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

          <View style={styles.earnSection}>
            <Text style={styles.sectionTitle}>Come guadagnare punti</Text>
            {EARN_METHODS.map((m, i) => (
              <View key={i} style={styles.earnRow}>
                <View style={[styles.earnIcon, { backgroundColor: m.bonus ? colors.accent + '20' : colors.success + '18' }]}>
                  <Ionicons name={m.icon} size={18} color={m.bonus ? colors.accent : colors.success} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.earnTitle}>{m.title}</Text>
                  <Text style={styles.earnDesc}>{m.desc}</Text>
                </View>
                {m.bonus && (
                  <View style={styles.bonusBadge}>
                    <Text style={styles.bonusBadgeText}>BONUS</Text>
                  </View>
                )}
              </View>
            ))}
          </View>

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
                  : tx.type === 'manual' ? 'star-outline'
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
  headerTitle: { fontSize: 22, fontFamily: 'Inter_700Bold', color: colors.text, flex: 1 },
  scroll: { flex: 1 },
  centerContent: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40, gap: 16 },
  emptyTitle: { fontSize: 20, fontFamily: 'Inter_700Bold', color: colors.text, textAlign: 'center' },
  emptySubtitle: { fontSize: 14, fontFamily: 'Inter_400Regular', color: colors.textSecondary, textAlign: 'center', lineHeight: 21 },
  loginBtn: { backgroundColor: colors.accent, paddingHorizontal: 32, paddingVertical: 14, borderRadius: 14, marginTop: 8 },
  loginBtnText: { fontSize: 16, fontFamily: 'Inter_600SemiBold', color: '#fff' },

  cardContainer: { alignItems: 'center', marginHorizontal: 20, marginTop: 8, marginBottom: 20 },

  suspendedBanner: {
    marginHorizontal: 20, marginBottom: 12,
    backgroundColor: '#FF950020', borderRadius: 10, padding: 12,
    flexDirection: 'row', alignItems: 'center', gap: 8,
    borderWidth: 1, borderColor: '#FF950040',
  },
  suspendedText: { fontSize: 12, fontFamily: 'Inter_500Medium', color: '#FF9500' },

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
  tierProgressBadgeText: { fontSize: 12, fontFamily: 'Inter_600SemiBold' },
  tierProgressPts: { fontSize: 12, fontFamily: 'Inter_400Regular', color: colors.textSecondary },
  progressBarBg: { height: 5, backgroundColor: colors.border, borderRadius: 3, overflow: 'hidden', marginBottom: 8 },
  progressBarFill: { height: 5, borderRadius: 3 },
  tierProgressPerk: { fontSize: 12, fontFamily: 'Inter_400Regular', color: colors.textSecondary },

  multiplierBadge: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 7, paddingVertical: 2 },
  multiplierText: { fontSize: 12, fontFamily: 'Inter_700Bold' },
  multiplierBadgeSm: { borderWidth: 1, borderRadius: 6, paddingHorizontal: 5, paddingVertical: 1 },
  multiplierTextSm: { fontSize: 10, fontFamily: 'Inter_700Bold' },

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
  redeemInfoText: { flex: 1, fontSize: 14, fontFamily: 'Inter_400Regular', color: colors.textSecondary, lineHeight: 20 },

  earnSection: {
    marginHorizontal: 20, backgroundColor: colors.card,
    borderRadius: 16, padding: 20, marginBottom: 16,
    borderWidth: 1, borderColor: colors.border,
  },
  earnRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.border },
  earnIcon: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  earnTitle: { fontSize: 14, fontFamily: 'Inter_600SemiBold', color: colors.text, marginBottom: 2 },
  earnDesc: { fontSize: 12, fontFamily: 'Inter_400Regular', color: colors.textSecondary },
  bonusBadge: { backgroundColor: colors.accent + '20', borderRadius: 6, paddingHorizontal: 7, paddingVertical: 3 },
  bonusBadgeText: { fontSize: 9, fontFamily: 'Inter_700Bold', color: colors.accent, letterSpacing: 0.5 },

  historyCard: { marginHorizontal: 20, backgroundColor: colors.card, borderRadius: 16, padding: 20, marginBottom: 16, borderWidth: 1, borderColor: colors.border },
  historyHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  sectionTitle: { fontSize: 16, fontFamily: 'Inter_600SemiBold', color: colors.text, marginBottom: 12 },
  seeAll: { fontSize: 14, fontFamily: 'Inter_600SemiBold', color: colors.accent },
  txRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.border },
  txIcon: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  txInfo: { flex: 1 },
  txDesc: { fontSize: 14, fontFamily: 'Inter_500Medium', color: colors.text, marginBottom: 2 },
  txMeta: { fontSize: 12, fontFamily: 'Inter_400Regular', color: colors.textTertiary },
  txPoints: { fontSize: 14, fontFamily: 'Inter_700Bold' },
  txEur: { fontSize: 12, fontFamily: 'Inter_400Regular', color: colors.textTertiary, marginTop: 1 },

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
  heroPct: { fontSize: 64, fontFamily: 'Inter_700Bold', color: '#fff', lineHeight: 70 },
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
  calcChipText: { fontSize: 12, fontFamily: 'Inter_600SemiBold', color: 'rgba(255,255,255,0.55)' },
  calcChipTextActive: { color: '#fff' },
  calcResultRow: { flexDirection: 'row', gap: 12 },
  calcResultBox: { flex: 1, backgroundColor: 'rgba(255,255,255,0.04)', borderRadius: 12, padding: 12 },
  calcResultDivider: { width: 1, backgroundColor: 'rgba(255,255,255,0.08)' },
  calcResultLabel: { fontSize: 10, fontFamily: 'Inter_500Medium', color: 'rgba(255,255,255,0.35)', marginBottom: 4 },
  calcResultValue: { fontSize: 16, fontFamily: 'Inter_700Bold', color: '#fff' },

  benefitsSection: { paddingTop: 28, paddingHorizontal: 20, paddingBottom: 4 },
  benefitsSectionTitle: { fontSize: 16, fontFamily: 'Inter_600SemiBold', color: colors.text, marginBottom: 16 },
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
  tierPreviewTitle: { fontSize: 16, fontFamily: 'Inter_600SemiBold', color: colors.text, marginBottom: 12, paddingHorizontal: 20 },
  tierCard: {
    width: 148, borderRadius: 16, padding: 14,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)', gap: 4,
  },
  tierCardName: { fontSize: 14, fontFamily: 'Inter_700Bold', marginTop: 4 },
  tierCardPerk: { fontSize: 12, fontFamily: 'Inter_400Regular', color: 'rgba(255,255,255,0.4)', lineHeight: 16, marginTop: 2 },
  tierCardThresh: { fontSize: 10, fontFamily: 'Inter_600SemiBold', color: 'rgba(255,255,255,0.3)', marginTop: 6 },

  ctaSection: { paddingHorizontal: 20, paddingTop: 24 },
  activateBtn: {
    backgroundColor: colors.accent, borderRadius: 16, padding: 18,
    flexDirection: 'row', alignItems: 'center',
    justifyContent: 'center', gap: 10, marginBottom: 10,
  },
  activateBtnText: { fontSize: 16, fontFamily: 'Inter_700Bold', color: '#fff' },
  activateSub: { fontSize: 12, fontFamily: 'Inter_400Regular', color: colors.textSecondary, textAlign: 'center' },
});
