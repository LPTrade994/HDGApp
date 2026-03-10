import React, { useEffect, useRef, useState } from "react";
import { View, Text, Image, StyleSheet, Dimensions } from "react-native";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withDelay,
  withSpring,
  runOnJS,
  Easing,
} from "react-native-reanimated";
import { LinearGradient } from "expo-linear-gradient";

const { width, height } = Dimensions.get("window");

const CORNER_SIZE = 22;
const CORNER_THICKNESS = 2;
const MIN_DISPLAY_MS = 1500;

interface SplashScreenOverlayProps {
  progress: number;
  onFinish: () => void;
}

function CornerDecor({ position }: { position: "tl" | "tr" | "bl" | "br" }) {
  const isRight = position === "tr" || position === "br";
  const isBottom = position === "bl" || position === "br";

  return (
    <View
      style={[
        styles.corner,
        isRight ? styles.cornerRight : styles.cornerLeft,
        isBottom ? styles.cornerBottom : styles.cornerTop,
      ]}
    >
      <View
        style={[
          styles.cornerH,
          isRight ? { right: 0 } : { left: 0 },
          isBottom ? { bottom: 0 } : { top: 0 },
        ]}
      />
      <View
        style={[
          styles.cornerV,
          isRight ? { right: 0 } : { left: 0 },
          isBottom ? { bottom: 0 } : { top: 0 },
        ]}
      />
    </View>
  );
}

export default function SplashScreenOverlay({ progress, onFinish }: SplashScreenOverlayProps) {
  const logoOpacity = useSharedValue(0);
  const logoScale = useSharedValue(0.80);
  const overlayOpacity = useSharedValue(1);
  const accentScaleX = useSharedValue(0);
  const accentOpacity = useSharedValue(0);
  const taglineOpacity = useSharedValue(0);
  const taglineTranslateY = useSharedValue(10);
  const cornersOpacity = useSharedValue(0);
  const loadBarWidth = useSharedValue(0);

  const minTimeReached = useRef(false);
  const loadComplete = useRef(false);
  const finishing = useRef(false);

  const triggerFinish = () => {
    if (finishing.current) return;
    if (!minTimeReached.current || !loadComplete.current) return;
    finishing.current = true;
    overlayOpacity.value = withTiming(
      0,
      { duration: 500, easing: Easing.in(Easing.quad) },
      (finished) => {
        if (finished) runOnJS(onFinish)();
      }
    );
  };

  useEffect(() => {
    logoOpacity.value = withTiming(1, {
      duration: 700,
      easing: Easing.out(Easing.quad),
    });
    logoScale.value = withSpring(1, { damping: 14, stiffness: 110, mass: 0.9 });

    accentOpacity.value = withDelay(400, withTiming(1, { duration: 300 }));
    accentScaleX.value = withDelay(
      400,
      withTiming(1, { duration: 550, easing: Easing.out(Easing.quad) })
    );

    taglineOpacity.value = withDelay(850, withTiming(1, { duration: 450 }));
    taglineTranslateY.value = withDelay(
      850,
      withTiming(0, { duration: 450, easing: Easing.out(Easing.quad) })
    );

    cornersOpacity.value = withDelay(500, withTiming(1, { duration: 500 }));

    const timer = setTimeout(() => {
      minTimeReached.current = true;
      triggerFinish();
    }, MIN_DISPLAY_MS);

    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    const targetWidth = width * 0.72 * Math.min(progress, 1);
    loadBarWidth.value = withTiming(targetWidth, {
      duration: 300,
      easing: Easing.out(Easing.quad),
    });

    if (progress >= 1) {
      loadComplete.current = true;
      triggerFinish();
    }
  }, [progress]);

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

  const taglineAnimatedStyle = useAnimatedStyle(() => ({
    opacity: taglineOpacity.value,
    transform: [{ translateY: taglineTranslateY.value }],
  }));

  const cornersAnimatedStyle = useAnimatedStyle(() => ({
    opacity: cornersOpacity.value,
  }));

  const loadBarAnimatedStyle = useAnimatedStyle(() => ({
    width: loadBarWidth.value,
  }));

  return (
    <Animated.View style={[styles.container, overlayAnimatedStyle]}>
      <LinearGradient
        colors={["#0d0000", "#000000", "#000000", "#0d0000"]}
        locations={[0, 0.3, 0.7, 1]}
        style={StyleSheet.absoluteFill}
      />

      <Animated.View style={[styles.cornersWrapper, cornersAnimatedStyle]} pointerEvents="none">
        <CornerDecor position="tl" />
        <CornerDecor position="tr" />
        <CornerDecor position="bl" />
        <CornerDecor position="br" />
      </Animated.View>

      <View style={styles.content}>
        <Animated.View style={[styles.logoContainer, logoAnimatedStyle]}>
          <Image
            source={require("../assets/images/logo.png")}
            style={styles.logo}
            resizeMode="contain"
          />
        </Animated.View>

        <Animated.View style={[styles.accentLine, accentAnimatedStyle]} />

        <Animated.View style={[styles.taglineContainer, taglineAnimatedStyle]}>
          <Text style={styles.tagline}>IL TUO STORE GAMING</Text>
        </Animated.View>
      </View>

      <View style={styles.loadBarContainer}>
        <View style={styles.loadBarTrack}>
          <Animated.View style={[styles.loadBarFill, loadBarAnimatedStyle]} />
        </View>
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
  cornersWrapper: {
    ...StyleSheet.absoluteFillObject,
  },
  corner: {
    position: "absolute",
    width: CORNER_SIZE,
    height: CORNER_SIZE,
  },
  cornerLeft: { left: 24 },
  cornerRight: { right: 24 },
  cornerTop: { top: 24 },
  cornerBottom: { bottom: 24 },
  cornerH: {
    position: "absolute",
    width: CORNER_SIZE,
    height: CORNER_THICKNESS,
    backgroundColor: "#CC0000",
  },
  cornerV: {
    position: "absolute",
    width: CORNER_THICKNESS,
    height: CORNER_SIZE,
    backgroundColor: "#CC0000",
  },
  content: {
    alignItems: "center",
    justifyContent: "center",
  },
  logoContainer: {
    alignItems: "center",
  },
  logo: {
    width: width * 0.88,
    height: width * 0.88 * 0.22,
  },
  accentLine: {
    marginTop: 22,
    width: width * 0.52,
    height: 2,
    backgroundColor: "#CC0000",
    borderRadius: 1,
  },
  taglineContainer: {
    marginTop: 14,
  },
  tagline: {
    color: "#888888",
    fontSize: 11,
    letterSpacing: 4,
    fontFamily: "Inter_400Regular",
  },
  loadBarContainer: {
    position: "absolute",
    bottom: height * 0.10,
    alignItems: "center",
  },
  loadBarTrack: {
    width: width * 0.72,
    height: 2,
    backgroundColor: "#1c1c1c",
    borderRadius: 1,
    overflow: "hidden",
  },
  loadBarFill: {
    height: 2,
    backgroundColor: "#CC0000",
    borderRadius: 1,
  },
});
