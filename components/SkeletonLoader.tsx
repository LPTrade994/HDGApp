import { useEffect, useMemo } from 'react';
import { StyleSheet, View, Dimensions } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { ThemeColors } from '@/constants/colors';
import { useTheme } from '@/contexts/ThemeContext';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const SHIMMER_BAND = Math.round(SCREEN_WIDTH * 0.65);
const SHIMMER_DURATION = 1400;

interface SkeletonProps {
  width: number | `${number}%`;
  height: number;
  borderRadius?: number;
  style?: object;
}

export default function SkeletonLoader({ width, height, borderRadius = 8, style }: SkeletonProps) {
  const { colors, isDark } = useTheme();
  const translateX = useSharedValue(-SHIMMER_BAND);

  useEffect(() => {
    translateX.value = withRepeat(
      withTiming(SCREEN_WIDTH + SHIMMER_BAND, {
        duration: SHIMMER_DURATION,
        easing: Easing.linear,
      }),
      -1,
      false
    );
  }, []);

  const shimmerStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  const highlight = isDark ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.75)';

  return (
    <View
      style={[
        {
          width: width,
          height,
          borderRadius,
          backgroundColor: colors.skeleton,
          overflow: 'hidden',
        },
        style,
      ]}
    >
      <Animated.View style={[StyleSheet.absoluteFill, shimmerStyle, { width: SHIMMER_BAND }]}>
        <LinearGradient
          colors={['transparent', highlight, 'transparent']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={{ flex: 1 }}
        />
      </Animated.View>
    </View>
  );
}

export function ProductCardSkeleton({ fullWidth }: { fullWidth?: boolean }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makePCSStyles(colors), [colors]);

  return (
    <View style={[styles.card, fullWidth && styles.cardFull]}>
      <View style={styles.imageArea}>
        <SkeletonLoader width="100%" height={170} borderRadius={0} />
      </View>
      <View style={styles.info}>
        <SkeletonLoader width="85%" height={12} borderRadius={6} />
        <SkeletonLoader width="60%" height={12} borderRadius={6} />
        <View style={styles.bottomRow}>
          <SkeletonLoader width="40%" height={16} borderRadius={6} />
          <SkeletonLoader width={32} height={32} borderRadius={16} />
        </View>
      </View>
    </View>
  );
}

export function HomeBannerSkeleton() {
  return (
    <View style={{ marginHorizontal: 16, borderRadius: 16, overflow: 'hidden' }}>
      <SkeletonLoader width="100%" height={180} borderRadius={16} />
    </View>
  );
}

export function HomeCategoryRowSkeleton() {
  return (
    <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingVertical: 4 }}>
      {Array.from({ length: 5 }).map((_, i) => (
        <SkeletonLoader key={i} width={80} height={34} borderRadius={17} />
      ))}
    </View>
  );
}

export function HomeProductSectionSkeleton() {
  return (
    <View style={{ paddingVertical: 8, gap: 12 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16 }}>
        <SkeletonLoader width={130} height={18} borderRadius={8} />
        <SkeletonLoader width={80} height={14} borderRadius={6} />
      </View>
      <View style={{ flexDirection: 'row', gap: 12, paddingHorizontal: 16 }}>
        {Array.from({ length: 3 }).map((_, i) => (
          <ProductCardSkeleton key={i} />
        ))}
      </View>
    </View>
  );
}

export function ProductDetailSkeleton() {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <SkeletonLoader width="100%" height={320} borderRadius={0} />
      <View style={{ padding: 20, gap: 14 }}>
        <SkeletonLoader width="40%" height={12} borderRadius={6} />
        <SkeletonLoader width="90%" height={22} borderRadius={8} />
        <SkeletonLoader width="70%" height={22} borderRadius={8} />
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center', marginTop: 4 }}>
          <SkeletonLoader width={100} height={32} borderRadius={8} />
          <SkeletonLoader width={70} height={20} borderRadius={6} />
        </View>
        <View style={{ gap: 8, marginTop: 8 }}>
          <SkeletonLoader width="100%" height={12} borderRadius={6} />
          <SkeletonLoader width="95%" height={12} borderRadius={6} />
          <SkeletonLoader width="80%" height={12} borderRadius={6} />
          <SkeletonLoader width="90%" height={12} borderRadius={6} />
          <SkeletonLoader width="65%" height={12} borderRadius={6} />
        </View>
      </View>
    </View>
  );
}

export function OrderCardSkeleton() {
  const { colors } = useTheme();
  return (
    <View style={{ backgroundColor: colors.card, borderRadius: 14, padding: 16, gap: 14 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <View style={{ gap: 8 }}>
          <SkeletonLoader width={100} height={16} borderRadius={6} />
          <SkeletonLoader width={80} height={12} borderRadius={6} />
        </View>
        <SkeletonLoader width={90} height={28} borderRadius={8} />
      </View>
      <View style={{ height: 1, backgroundColor: colors.border }} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <SkeletonLoader width={80} height={12} borderRadius={6} />
        <SkeletonLoader width={70} height={22} borderRadius={6} />
      </View>
    </View>
  );
}

export function WishlistItemSkeleton() {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', backgroundColor: colors.card, borderRadius: 14, overflow: 'hidden' }}>
      <SkeletonLoader width={110} height={150} borderRadius={0} />
      <View style={{ flex: 1, padding: 12, gap: 10 }}>
        <SkeletonLoader width="90%" height={14} borderRadius={6} />
        <SkeletonLoader width="75%" height={14} borderRadius={6} />
        <SkeletonLoader width={70} height={22} borderRadius={6} />
        <SkeletonLoader width="100%" height={14} borderRadius={6} />
        <SkeletonLoader width="55%" height={34} borderRadius={20} />
      </View>
    </View>
  );
}

export function ProfileSkeleton() {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 16, paddingHorizontal: 20 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: colors.card, borderRadius: 16, padding: 16 }}>
        <SkeletonLoader width={56} height={56} borderRadius={28} />
        <View style={{ gap: 8, flex: 1 }}>
          <SkeletonLoader width="60%" height={16} borderRadius={6} />
          <SkeletonLoader width="80%" height={12} borderRadius={6} />
        </View>
        <SkeletonLoader width={24} height={24} borderRadius={12} />
      </View>
      {[0, 1].map((section) => (
        <View key={section} style={{ backgroundColor: colors.card, borderRadius: 14, overflow: 'hidden' }}>
          <View style={{ padding: 12, paddingBottom: 8 }}>
            <SkeletonLoader width={90} height={12} borderRadius={4} />
          </View>
          {[0, 1, 2, 3].map((row) => (
            <View key={row} style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14, gap: 12, borderTopWidth: row > 0 ? 1 : 0, borderTopColor: colors.border }}>
              <SkeletonLoader width={24} height={24} borderRadius={8} />
              <SkeletonLoader width="55%" height={14} borderRadius={6} />
              <View style={{ flex: 1 }} />
              <SkeletonLoader width={20} height={20} borderRadius={4} />
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

const makePCSStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    card: {
      width: 175,
      backgroundColor: colors.card,
      borderRadius: 18,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: colors.borderLight,
    },
    cardFull: { width: '100%' },
    imageArea: {
      width: '100%',
      backgroundColor: colors.inputBg,
      overflow: 'hidden',
    },
    info: {
      paddingHorizontal: 12,
      paddingTop: 10,
      paddingBottom: 12,
      gap: 8,
    },
    bottomRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 2,
    },
  });
