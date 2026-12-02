import { useEffect, useState } from "react";
import { View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import Svg, { Polygon } from "react-native-svg";

/**
 * A string of triangular flags hanging from a thin line, like the market-stall bunting on web.
 * Decoration only: no touches, hidden from screen readers.
 *
 * Usage: the parent positions it, usually pinned to the top of a header.
 *   <Bunting style={{ position: "absolute", top: 0, left: 0, right: 0 }} />
 * It fills the width of its parent and fits as many flags as the width allows.
 * Flags sway about their hang point (even flags on the `sway` 4.2 s timing, odd flags on the
 * `swing` 5.2 s timing). Everything is still under reduced motion.
 */

const FLAG_COLORS = ["#0B3D6B", "#D69A5E", "#5B8DC4", "#9CC0E6"] as const;
const FLAG_W = 18;
const FLAG_H = 18;
const GAP = 3;
const LINE_COLOR = "#0B3D6B";

function Flag({ color, index, animate }: { color: string; index: number; animate: boolean }) {
  const progress = useSharedValue(0);
  const even = index % 2 === 0;
  const amplitude = even ? 1.3 : 1.8;
  const duration = even ? 4200 : 5200;

  useEffect(() => {
    if (!animate) {
      progress.value = 0.5;
      return;
    }
    // Odd flags start from the other end, so neighbours are out of step.
    progress.value = even ? 0 : 1;
    progress.value = withRepeat(
      withTiming(even ? 1 : 0, { duration, easing: Easing.inOut(Easing.ease) }),
      -1,
      true,
    );
  }, [animate, even, duration, progress]);

  const style = useAnimatedStyle(() => ({
    transformOrigin: "50% 0%",
    transform: [{ rotate: `${-amplitude + progress.value * amplitude * 2}deg` }],
  }));

  return (
    <Animated.View style={[{ width: FLAG_W, height: FLAG_H, marginHorizontal: GAP / 2 }, style]}>
      <Svg width={FLAG_W} height={FLAG_H} viewBox="0 0 18 18">
        <Polygon points="0,0 18,0 9,18" fill={color} />
      </Svg>
    </Animated.View>
  );
}

export function Bunting({ style }: { style?: StyleProp<ViewStyle> }) {
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(0);

  const onLayout = (e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width));
  const count = Math.max(0, Math.floor(width / (FLAG_W + GAP)));

  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={onLayout}
      style={[{ alignSelf: "stretch", overflow: "hidden" }, style]}
    >
      <View style={{ height: 1, backgroundColor: LINE_COLOR, opacity: 0.5 }} />
      <View style={{ flexDirection: "row", justifyContent: "center" }}>
        {Array.from({ length: count }, (_, i) => (
          <Flag key={i} index={i} color={FLAG_COLORS[i % FLAG_COLORS.length]} animate={!reduced} />
        ))}
      </View>
    </View>
  );
}
