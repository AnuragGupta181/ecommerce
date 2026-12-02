import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type PressScaleProps = Omit<PressableProps, "style"> & { style?: StyleProp<ViewStyle> };

/** Drop-in for Pressable: scales to 0.97 over 120 ms while pressed. No motion under reduced motion. */
export function PressScale({ onPressIn, onPressOut, style, ...rest }: PressScaleProps) {
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  return (
    <AnimatedPressable
      {...rest}
      onPressIn={(e) => {
        if (!reduced) scale.set(withTiming(0.97, { duration: 120 }));
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        if (!reduced) scale.set(withTiming(1, { duration: 120 }));
        onPressOut?.(e);
      }}
      style={[style, animated]}
    />
  );
}
