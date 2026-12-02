import { useEffect } from "react";
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle, Path, Rect } from "react-native-svg";

type Shape =
  | { kind: "path"; d: string }
  | { kind: "rect"; x: number; y: number; w: number; h: number; rx: number }
  | { kind: "circle"; cx: number; cy: number; r: number };

/** Shapes copied from lucide (24x24 grid), so each stroke can be drawn on its own. */
const SHAPES = {
  house: [
    { kind: "path", d: "M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8" },
    { kind: "path", d: "M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" },
  ],
  grid: [
    { kind: "rect", x: 3, y: 3, w: 7, h: 7, rx: 1 },
    { kind: "rect", x: 14, y: 3, w: 7, h: 7, rx: 1 },
    { kind: "rect", x: 14, y: 14, w: 7, h: 7, rx: 1 },
    { kind: "rect", x: 3, y: 14, w: 7, h: 7, rx: 1 },
  ],
  heart: [
    {
      kind: "path",
      d: "M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5",
    },
  ],
  cart: [
    { kind: "path", d: "m2.05 2.05 1.099-.028a1 1 0 0 1 1.008.815l2.69 14.347A1 1 0 0 0 7.83 18H18" },
    { kind: "path", d: "M4.563 5h16.435a1 1 0 0 1 .981 1.204l-1.026 6.226A2 2 0 0 1 18.962 14H6.25" },
    { kind: "circle", cx: 18, cy: 20, r: 2 },
    { kind: "circle", cx: 8, cy: 20, r: 2 },
  ],
  user: [
    { kind: "path", d: "M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" },
    { kind: "circle", cx: 12, cy: 7, r: 4 },
  ],
} as const satisfies Record<string, readonly Shape[]>;

export type TabIconName = keyof typeof SHAPES;

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedRect = Animated.createAnimatedComponent(Rect);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** Longer than any single stroke here, so one dash covers a shape and the offset reveals it. */
const DASH = 100;

/**
 * A tab icon that redraws stroke by stroke (0.8 s) and pops (0.85 > 1.12 > 1 over 0.45 s) each
 * time `playKey` changes, as on web. Static when motion is reduced.
 */
export function TabIcon({ name, size, color, strokeWidth, playKey }: { name: TabIconName; size: number; color: string; strokeWidth: number; playKey: number }) {
  const reduced = useReducedMotion();
  const progress = useSharedValue(1);
  const scale = useSharedValue(1);

  useEffect(() => {
    if (reduced || playKey === 0) return;
    progress.set(0);
    progress.set(withTiming(1, { duration: 800, easing: Easing.out(Easing.quad) }));
    scale.set(
      withSequence(
        withTiming(0.85, { duration: 0 }),
        withTiming(1.12, { duration: 270, easing: Easing.out(Easing.quad) }),
        withTiming(1, { duration: 180, easing: Easing.out(Easing.quad) })
      )
    );
  }, [playKey, reduced, progress, scale]);

  const strokeProps = useAnimatedProps(() => ({ strokeDashoffset: DASH * (1 - progress.get()) }));
  const popStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  const common = { stroke: color, strokeWidth, strokeLinecap: "round", strokeLinejoin: "round", fill: "none", strokeDasharray: [DASH, DASH], animatedProps: strokeProps } as const;

  return (
    <Animated.View style={popStyle}>
      <Svg width={size} height={size} viewBox="0 0 24 24">
        {SHAPES[name].map((s: Shape, i) => {
          if (s.kind === "path") return <AnimatedPath key={i} d={s.d} {...common} />;
          if (s.kind === "rect") return <AnimatedRect key={i} x={s.x} y={s.y} width={s.w} height={s.h} rx={s.rx} {...common} />;
          return <AnimatedCircle key={i} cx={s.cx} cy={s.cy} r={s.r} {...common} />;
        })}
      </Svg>
    </Animated.View>
  );
}
