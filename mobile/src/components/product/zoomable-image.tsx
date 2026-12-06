import { Image } from "expo-image";
import { StyleSheet } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

const MAX_SCALE = 4;
const DOUBLE_TAP_SCALE = 2.5;

function clamp(value: number, min: number, max: number) {
  "worklet";
  return Math.min(Math.max(value, min), max);
}

/**
 * One photo in the full-screen viewer: pinch to zoom, drag to look around, double-tap to zoom in
 * or out. `onZoomChange` lets the pager stop swiping while a photo is zoomed.
 */
export function ZoomableImage({ uri, label, width, height, onZoomChange }: { uri: string; label?: string; width: number; height: number; onZoomChange: (zoomed: boolean) => void }) {
  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const savedX = useSharedValue(0);
  const savedY = useSharedValue(0);

  // How far the photo may move at a scale before its edge leaves the screen edge.
  const limitX = (s: number) => {
    "worklet";
    return (width * (s - 1)) / 2;
  };
  const limitY = (s: number) => {
    "worklet";
    return (height * (s - 1)) / 2;
  };

  const reset = () => {
    "worklet";
    scale.value = withTiming(1);
    savedScale.value = 1;
    x.value = withTiming(0);
    y.value = withTiming(0);
    savedX.value = 0;
    savedY.value = 0;
    scheduleOnRN(onZoomChange, false);
  };

  const pinch = Gesture.Pinch()
    .onUpdate((event) => {
      scale.value = clamp(savedScale.value * event.scale, 1, MAX_SCALE);
    })
    .onEnd(() => {
      if (scale.value < 1.05) return reset();
      savedScale.value = scale.value;
      x.value = withTiming(clamp(x.value, -limitX(scale.value), limitX(scale.value)));
      y.value = withTiming(clamp(y.value, -limitY(scale.value), limitY(scale.value)));
      savedX.value = x.value;
      savedY.value = y.value;
      scheduleOnRN(onZoomChange, true);
    });

  // Dragging only takes over when zoomed in; otherwise the touch belongs to the pager's swipe.
  const pan = Gesture.Pan()
    .manualActivation(true)
    .onTouchesMove((_event, manager) => {
      if (savedScale.value > 1) manager.activate();
      else manager.fail();
    })
    .onUpdate((event) => {
      x.value = clamp(savedX.value + event.translationX, -limitX(scale.value), limitX(scale.value));
      y.value = clamp(savedY.value + event.translationY, -limitY(scale.value), limitY(scale.value));
    })
    .onEnd(() => {
      savedX.value = x.value;
      savedY.value = y.value;
    });

  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd(() => {
      if (savedScale.value > 1) return reset();
      scale.value = withTiming(DOUBLE_TAP_SCALE);
      savedScale.value = DOUBLE_TAP_SCALE;
      scheduleOnRN(onZoomChange, true);
    });

  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { translateY: y.value }, { scale: scale.value }] }));

  return (
    <GestureDetector gesture={Gesture.Exclusive(doubleTap, Gesture.Simultaneous(pinch, pan))}>
      <Animated.View style={[{ width, height }, style]}>
        <Image source={uri} accessibilityLabel={label} style={StyleSheet.absoluteFill} contentFit="contain" transition={150} />
      </Animated.View>
    </GestureDetector>
  );
}
