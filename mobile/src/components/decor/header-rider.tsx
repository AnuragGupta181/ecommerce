import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { StyleSheet, View, type LayoutChangeEvent } from "react-native";
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

/**
 * A small courier bike riding right to left along the bottom edge of a header, like the header
 * rider on web (the drawing faces left). Decoration only: no touches, hidden from screen readers.
 *
 * Usage: render inside the header view; it pins itself to the header's bottom edge and clips at
 * the header's left and right. Put the header's real content in later siblings so it paints over:
 *   <View style={{ position: "relative" }}>
 *     <HeaderRider />
 *     ...logo, search, basket...
 *   </View>
 * One 30 s linear pass, then it loops. Parked at the right edge under reduced motion.
 */

const BIKE = require("../../../assets/illustrations/courier-bike.webp");
const SIZE = 44;
const DURATION_MS = 30_000;
const PARK_MARGIN = 12;

export function HeaderRider() {
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(0);
  const x = useSharedValue(0);

  useEffect(() => {
    if (width <= 0) return;
    if (reduced) {
      cancelAnimation(x);
      x.value = width - SIZE - PARK_MARGIN;
      return;
    }
    x.value = width;
    x.value = withRepeat(withTiming(-SIZE, { duration: DURATION_MS, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(x);
  }, [width, reduced, x]);

  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={(e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width))}
      style={styles.track}
    >
      {width > 0 ? (
        <Animated.View style={[styles.bike, style]}>
          <Image source={BIKE} style={StyleSheet.absoluteFill} contentFit="contain" />
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { position: "absolute", left: 0, right: 0, bottom: 0, height: SIZE, overflow: "hidden" },
  bike: { position: "absolute", left: 0, bottom: 0, width: SIZE, height: SIZE, opacity: 0.35 },
});
