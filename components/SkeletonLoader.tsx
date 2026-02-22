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

export function ProductCardSkeleton() {
  return (
    <View style={skeletonStyles.card}>
      <SkeletonLoader width="100%" height={180} borderRadius={0} />
      <View style={skeletonStyles.info}>
        <SkeletonLoader width="85%" height={14} borderRadius={4} />
        <SkeletonLoader width="60%" height={14} borderRadius={4} />
        <SkeletonLoader width="40%" height={18} borderRadius={4} />
      </View>
    </View>
  );
}

const skeletonStyles = StyleSheet.create({
  card: {
    width: 170,
    backgroundColor: Colors.dark.card,
    borderRadius: 14,
    overflow: 'hidden',
  },
  info: {
    padding: 10,
    gap: 6,
  },
});
