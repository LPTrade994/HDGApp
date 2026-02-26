import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useSharedValue, useAnimatedStyle, withRepeat, withTiming } from 'react-native-reanimated';
import Colors from '@/constants/colors';

interface SkeletonProps {
  width: number | string;
  height: number;
  borderRadius?: number;
  style?: any;
}

export default function SkeletonLoader({ width, height, borderRadius = 8, style }: SkeletonProps) {
  const opacity = useSharedValue(0.3);

  useEffect(() => {
    opacity.value = withRepeat(withTiming(0.7, { duration: 800 }), -1, true);
  }, []);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  return (
    <Animated.View
      style={[
        {
          width: width as any,
          height,
          borderRadius,
          backgroundColor: Colors.dark.skeleton,
        },
        animatedStyle,
        style,
      ]}
    />
  );
}

export function ProductCardSkeleton({ fullWidth }: { fullWidth?: boolean }) {
  return (
    <View style={[skeletonStyles.card, fullWidth && skeletonStyles.cardFull]}>
      <View style={skeletonStyles.imageArea}>
        <SkeletonLoader width={60} height={60} borderRadius={8} />
      </View>
      <View style={skeletonStyles.info}>
        <SkeletonLoader width="85%" height={12} borderRadius={6} />
        <SkeletonLoader width="60%" height={12} borderRadius={6} />
        <View style={skeletonStyles.bottomRow}>
          <SkeletonLoader width="40%" height={16} borderRadius={6} />
          <SkeletonLoader width={32} height={32} borderRadius={16} />
        </View>
      </View>
    </View>
  );
}

const skeletonStyles = StyleSheet.create({
  card: {
    width: 175,
    backgroundColor: '#141414',
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  cardFull: {
    width: '100%',
  },
  imageArea: {
    width: '100%',
    height: 170,
    backgroundColor: '#0C0C0C',
    alignItems: 'center',
    justifyContent: 'center',
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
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
