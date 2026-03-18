import {
  StyleSheet, Text, View, Pressable, Animated, FlatList, Dimensions,
  NativeSyntheticEvent, NativeScrollEvent,
} from 'react-native';
import { useMemo, useRef, useState, useCallback } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '@/contexts/ThemeContext';
import { ThemeColors } from '@/constants/colors';

const SCREEN_W = Dimensions.get('window').width;

const TIER_VISUAL: Record<string, { accent: string; gradient: [string, string, string] }> = {
  Bronzo: { accent: '#CD7F32', gradient: ['#3d1f00', '#1a0a00', '#0a0500'] },
  Argento: { accent: '#C0C0C0', gradient: ['#2a2a2e', '#0d0d12', '#080810'] },
  Oro: { accent: '#FFD700', gradient: ['#2e2400', '#1a1200', '#0a0800'] },
  Platino: { accent: '#E8E8FF', gradient: ['#1a1a2e', '#0a0a1a', '#050510'] },
};

interface Tier {
  name: string;
  threshold: number;
  multiplier_label: string;
  perks: string;
}

interface LoyaltyTutorialProps {
  settings: {
    points_per_euro: number;
    euro_per_point: number;
    min_points_redeem: number;
  };
  tiers: Tier[];
  welcomeBonus: number;
  onDone: () => void;
}

export default function LoyaltyTutorial({ settings, tiers, welcomeBonus, onDone }: LoyaltyTutorialProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [currentSlide, setCurrentSlide] = useState(0);
  const flatListRef = useRef<FlatList>(null);
  const fadeAnim = useRef(new Animated.Value(1)).current;

  const pointsPerEuro = settings?.points_per_euro || 10;
  const euroPerPoint = settings?.euro_per_point || 0.01;
  const minPoints = settings?.min_points_redeem || 500;
  const bonus = welcomeBonus || 100;

  const slides = useMemo(() => [
    {
      id: 'welcome',
      iconName: 'card-outline' as const,
      iconColor: '#EE3124',
      iconBg: 'rgba(238,49,36,0.15)',
      title: 'Benvenuto in\nHDGaming Plus',
      subtitle: 'Il programma fedeltà di HDGaming che ti premia per ogni acquisto. Scopri come funziona in pochi passi.',
      extra: null,
    },
    {
      id: 'earn',
      iconName: 'flash-outline' as const,
      iconColor: '#EE3124',
      iconBg: 'rgba(238,49,36,0.15)',
      title: 'Guadagna punti\nautomaticamente',
      subtitle: `Per ogni euro speso ricevi ${pointsPerEuro} punti in automatico, senza dover fare nulla.`,
      extra: { type: 'earn_calc', pointsPerEuro },
    },
    {
      id: 'redeem',
      iconName: 'gift-outline' as const,
      iconColor: '#34C759',
      iconBg: 'rgba(52,199,89,0.12)',
      title: 'Riscatta i tuoi\npunti in sconti',
      subtitle: `Converti i punti in codici sconto da usare al checkout. Bastano ${minPoints.toLocaleString('it-IT')} pt per iniziare.`,
      extra: { type: 'redeem_calc', euroPerPoint, minPoints },
    },
    {
      id: 'levels',
      iconName: 'trophy-outline' as const,
      iconColor: '#FFD700',
      iconBg: 'rgba(255,215,0,0.12)',
      title: 'Scala i\nlivelli VIP',
      subtitle: 'Più acquisti, più sali di livello. Raggiungi i livelli superiori e moltiplica i tuoi punti.',
      extra: { type: 'tiers', tiers },
    },
    {
      id: 'bonus',
      iconName: 'star-outline' as const,
      iconColor: '#EE3124',
      iconBg: 'rgba(238,49,36,0.15)',
      title: `+${bonus} punti\ndi benvenuto`,
      subtitle: `Attiva adesso la tua carta HDGaming Plus e ricevi subito ${bonus} punti omaggio. Completamente gratis.`,
      extra: { type: 'cta', bonusValue: (bonus * euroPerPoint).toFixed(2) },
    },
  ], [pointsPerEuro, euroPerPoint, minPoints, tiers, bonus]);

  const goToSlide = useCallback((idx: number) => {
    flatListRef.current?.scrollToIndex({ index: idx, animated: true });
    setCurrentSlide(idx);
  }, []);

  const handleNext = useCallback(() => {
    if (currentSlide < slides.length - 1) {
      goToSlide(currentSlide + 1);
    } else {
      onDone();
    }
  }, [currentSlide, slides.length, goToSlide, onDone]);

  const handleScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const idx = Math.round(e.nativeEvent.contentOffset.x / SCREEN_W);
    if (idx !== currentSlide) {
      setCurrentSlide(idx);
    }
  }, [currentSlide]);

  const renderSlide = useCallback(({ item }: { item: typeof slides[0] }) => {
    return (
      <View style={styles.slide}>
        <View style={[styles.iconWrap, { backgroundColor: item.iconBg }]}>
          <Ionicons name={item.iconName} size={46} color={item.iconColor} />
        </View>

        <Text style={styles.slideTitle}>{item.title}</Text>
        <Text style={styles.slideSubtitle}>{item.subtitle}</Text>

        {item.extra?.type === 'earn_calc' && (
          <View style={styles.calcRow}>
            <View style={styles.calcBox}>
              <Text style={styles.calcVal}>€1</Text>
              <Text style={styles.calcLbl}>speso</Text>
            </View>
            <View style={styles.calcArrow}>
              <Ionicons name="arrow-forward" size={20} color="rgba(255,255,255,0.25)" />
            </View>
            <View style={[styles.calcBox, { borderWidth: 1, borderColor: 'rgba(238,49,36,0.3)' }]}>
              <Text style={[styles.calcVal, { color: '#EE3124' }]}>+{item.extra.pointsPerEuro} pt</Text>
              <Text style={styles.calcLbl}>guadagnati</Text>
            </View>
          </View>
        )}

        {item.extra?.type === 'redeem_calc' && (
          <View style={styles.calcRow}>
            <View style={styles.calcBox}>
              <Text style={styles.calcVal}>{(item.extra.minPoints ?? 0).toLocaleString('it-IT')} pt</Text>
              <Text style={styles.calcLbl}>minimo riscatto</Text>
            </View>
            <View style={styles.calcArrow}>
              <Ionicons name="arrow-forward" size={20} color="rgba(255,255,255,0.25)" />
            </View>
            <View style={[styles.calcBox, { borderWidth: 1, borderColor: 'rgba(52,199,89,0.3)' }]}>
              <Text style={[styles.calcVal, { color: '#34C759' }]}>
                €{((item.extra.minPoints ?? 0) * (item.extra.euroPerPoint ?? 0.01)).toFixed(2)}
              </Text>
              <Text style={styles.calcLbl}>valore sconto</Text>
            </View>
          </View>
        )}

        {item.extra?.type === 'tiers' && (
          <View style={styles.tiersGrid}>
            {(item.extra.tiers || []).map((t: Tier) => {
              const visual = TIER_VISUAL[t.name] || { accent: '#EE3124', gradient: ['#1a0000', '#0a0000', '#050000'] as [string, string, string] };
              return (
                <LinearGradient
                  key={t.name}
                  colors={visual.gradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.tierPill}
                >
                  <View style={[styles.tierMultBadge, { borderColor: visual.accent + '60', backgroundColor: visual.accent + '18' }]}>
                    <Text style={[styles.tierMultText, { color: visual.accent }]}>{t.multiplier_label}</Text>
                  </View>
                  <Text style={[styles.tierName, { color: visual.accent }]}>{t.name}</Text>
                  <Text style={styles.tierThresh}>
                    {t.threshold > 0 ? `da ${t.threshold.toLocaleString('it-IT')} pt` : 'Livello base'}
                  </Text>
                </LinearGradient>
              );
            })}
          </View>
        )}

        {item.extra?.type === 'cta' && (
          <View style={styles.bonusRow}>
            <View style={[styles.bonusIconWrap, { backgroundColor: 'rgba(238,49,36,0.15)' }]}>
              <Ionicons name="gift-outline" size={24} color="#EE3124" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.bonusVal}>Valore: €{item.extra.bonusValue}</Text>
              <Text style={styles.bonusSub}>gratis all'attivazione della carta</Text>
            </View>
          </View>
        )}
      </View>
    );
  }, [styles]);

  return (
    <View style={styles.container}>
      <Pressable style={styles.skipBtn} onPress={onDone} hitSlop={12}>
        <Text style={styles.skipText}>Salta</Text>
      </Pressable>

      <FlatList
        ref={flatListRef}
        data={slides}
        renderItem={renderSlide}
        keyExtractor={item => item.id}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={handleScroll}
        getItemLayout={(_, index) => ({ length: SCREEN_W, offset: SCREEN_W * index, index })}
        style={{ flex: 1 }}
        contentContainerStyle={{ alignItems: 'flex-start' }}
      />

      <View style={styles.dotsRow}>
        {slides.map((_, i) => (
          <Animated.View
            key={i}
            style={[styles.dot, i === currentSlide && styles.dotActive]}
          />
        ))}
      </View>

      <View style={styles.btnWrap}>
        <Pressable style={styles.nextBtn} onPress={handleNext}>
          <Text style={styles.nextBtnText}>
            {currentSlide === slides.length - 1 ? 'Inizia' : 'Avanti'}
          </Text>
          <Ionicons
            name={currentSlide === slides.length - 1 ? 'arrow-forward' : 'arrow-forward'}
            size={18}
            color="#fff"
          />
        </Pressable>
        {currentSlide < slides.length - 1 && (
          <Text style={styles.stepHint}>{currentSlide + 1} di {slides.length}</Text>
        )}
      </View>
    </View>
  );
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  container: { flex: 1 },

  skipBtn: {
    alignSelf: 'flex-end',
    paddingVertical: 8,
    paddingHorizontal: 20,
    marginBottom: 4,
  },
  skipText: {
    fontSize: 14,
    fontFamily: 'Inter_500Medium',
    color: colors.textSecondary,
  },

  slide: {
    width: SCREEN_W,
    paddingHorizontal: 28,
    paddingTop: 16,
    paddingBottom: 8,
    alignItems: 'center',
  },
  iconWrap: {
    width: 100,
    height: 100,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 28,
  },
  slideTitle: {
    fontSize: 28,
    fontFamily: 'Inter_700Bold',
    color: colors.text,
    textAlign: 'center',
    lineHeight: 36,
    marginBottom: 14,
  },
  slideSubtitle: {
    fontSize: 15,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 23,
    marginBottom: 28,
    maxWidth: 300,
  },

  calcRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.card,
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
    width: '100%',
  },
  calcBox: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 8,
    backgroundColor: colors.cardElevated,
    borderRadius: 12,
  },
  calcArrow: {
    width: 28,
    alignItems: 'center',
  },
  calcVal: {
    fontSize: 20,
    fontFamily: 'Inter_700Bold',
    color: colors.text,
    marginBottom: 3,
  },
  calcLbl: {
    fontSize: 10,
    fontFamily: 'Inter_400Regular',
    color: colors.textTertiary,
    textAlign: 'center',
  },

  tiersGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    width: '100%',
    justifyContent: 'center',
  },
  tierPill: {
    width: (SCREEN_W - 72) / 2,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    gap: 4,
  },
  tierMultBadge: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 2,
    alignSelf: 'flex-start',
    marginBottom: 6,
  },
  tierMultText: {
    fontSize: 12,
    fontFamily: 'Inter_700Bold',
  },
  tierName: {
    fontSize: 14,
    fontFamily: 'Inter_700Bold',
    marginBottom: 2,
  },
  tierThresh: {
    fontSize: 10,
    fontFamily: 'Inter_400Regular',
    color: 'rgba(255,255,255,0.35)',
  },

  bonusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    backgroundColor: colors.card,
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(238,49,36,0.25)',
    width: '100%',
  },
  bonusIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bonusVal: {
    fontSize: 18,
    fontFamily: 'Inter_700Bold',
    color: '#EE3124',
    marginBottom: 3,
  },
  bonusSub: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    color: colors.textSecondary,
  },

  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 14,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.border,
  },
  dotActive: {
    width: 22,
    backgroundColor: '#EE3124',
    borderRadius: 3,
  },

  btnWrap: {
    paddingHorizontal: 24,
    paddingBottom: 20,
    paddingTop: 4,
    gap: 10,
    alignItems: 'center',
  },
  nextBtn: {
    backgroundColor: '#EE3124',
    borderRadius: 16,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    width: '100%',
  },
  nextBtnText: {
    fontSize: 16,
    fontFamily: 'Inter_700Bold',
    color: '#fff',
  },
  stepHint: {
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    color: colors.textTertiary,
  },
});
