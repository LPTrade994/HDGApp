import React, { useEffect } from "react";
import { View, Image, StyleSheet, Dimensions } from "react-native";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withSequence,
  withDelay,
  withSpring,
  runOnJS,
  Easing,
} from "react-native-reanimated";

const { width } = Dimensions.get("window");

interface SplashScreenOverlayProps {
  onFinish: () => void;
}

export default function SplashScreenOverlay({ onFinish }: SplashScreenOverlayProps) {
  const logoOpacity = useSharedValue(0);
  const logoScale = useSharedValue(0.82);
  const overlayOpacity = useSharedValue(1);
  const accentScaleX = useSharedValue(0);
  const accentOpacity = useSharedValue(0);

  useEffect(() => {
    logoOpacity.value = withTiming(1, {
      duration: 600,
      easing: Easing.out(Easing.cubic),
    });
    logoScale.value = withSpring(1, {
      damping: 14,
      stiffness: 120,
      mass: 0.8,
    });

    accentOpacity.value = withDelay(
      400,
      withTiming(1, { duration: 300 })
    );
    accentScaleX.value = withDelay(
      400,
      withTiming(1, { duration: 500, easing: Easing.out(Easing.cubic) })
    );

    logoScale.value = withSequence(
      withSpring(1, { damping: 14, stiffness: 120, mass: 0.8 }),
      withDelay(
        700,
        withSequence(
          withTiming(1.04, { duration: 350, easing: Easing.inOut(Easing.sine) }),
          withTiming(1.0, { duration: 350, easing: Easing.inOut(Easing.sine) })
        )
      )
    );

    overlayOpacity.value = withDelay(
      1600,
      withTiming(0, { duration: 500, easing: Easing.in(Easing.cubic) }, (finished) => {
        if (finished) {
          runOnJS(onFinish)();
        }
      })
    );
  }, []);

  const logoAnimatedStyle = useAnimatedStyle(() => ({
    opacity: logoOpacity.value,
    transform: [{ scale: logoScale.value }],
  }));

  const overlayAnimatedStyle = useAnimatedStyle(() => ({
    opacity: overlayOpacity.value,
  }));

  const accentAnimatedStyle = useAnimatedStyle(() => ({
    opacity: accentOpacity.value,
    transform: [{ scaleX: accentScaleX.value }],
  }));

  return (
    <Animated.View style={[styles.container, overlayAnimatedStyle]}>
      <View style={styles.content}>
        <Animated.View style={[styles.logoContainer, logoAnimatedStyle]}>
          <Image
            source={require("../assets/images/logo.png")}
            style={styles.logo}
            resizeMode="contain"
          />
          <Animated.View style={[styles.accentLine, accentAnimatedStyle]} />
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "#000000",
    zIndex: 999,
    justifyContent: "center",
    alignItems: "center",
  },
  content: {
    alignItems: "center",
    justifyContent: "center",
  },
  logoContainer: {
    alignItems: "center",
  },
  logo: {
    width: width * 0.72,
    height: (width * 0.72) * 0.22,
  },
  accentLine: {
    marginTop: 20,
    width: width * 0.40,
    height: 2,
    backgroundColor: "#CC0000",
    borderRadius: 1,
  },
});
