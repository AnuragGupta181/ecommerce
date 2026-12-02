import { Image } from "expo-image";
import { useEffect } from "react";
import { StyleSheet, View, type DimensionValue } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

/**
 * Faint navy line drawings (Icons8 Ouch) behind a screen, as on the web store.
 * Decoration only: no touches, hidden from screen readers, clipped to the screen so nothing
 * scrolls sideways.
 *
 * Usage: render as the FIRST child of the screen's root view, so content paints over it:
 *   <View style={{ flex: 1 }}>
 *     <LineArt preset="home" />
 *     ...content...
 *   </View>
 * Presets: home, categories, search, shop, offers, auth. Browse screens, plus the sign-in and
 * sign-up pages ("auth"); not on other forms.
 * A few drawings drift up and down (6 s); all motion stops under reduced motion.
 */

const ART = {
  bike: { source: require("../../../assets/illustrations/courier-bike.webp"), ratio: 1 },
  walker: { source: require("../../../assets/illustrations/courier-walking.webp"), ratio: 253 / 320 },
  cart: { source: require("../../../assets/illustrations/grocery-cart.webp"), ratio: 273 / 320 },
  truck: { source: require("../../../assets/illustrations/hand-truck.webp"), ratio: 1 },
  map: { source: require("../../../assets/illustrations/map-route.webp"), ratio: 320 / 278 },
  medicines: { source: require("../../../assets/illustrations/medicines.webp"), ratio: 266 / 320 },
  parcel: { source: require("../../../assets/illustrations/parcel-bag.webp"), ratio: 320 / 246 },
  shopper: { source: require("../../../assets/illustrations/shopper-cart.webp"), ratio: 302 / 320 },
  shop: { source: require("../../../assets/illustrations/storefront.webp"), ratio: 1 },
} as const;

type ArtKey = keyof typeof ART;
type Preset = "home" | "categories" | "search" | "shop" | "offers" | "auth";
type Placement = {
  art: ArtKey;
  top: DimensionValue;
  side: "left" | "right";
  tilt: number;
  width?: number;
  opacity?: number;
  float?: boolean;
};

// Half off-screen on the outer edge, alternating sides down the page.
const PRESETS: Record<Preset, Placement[]> = {
  home: [
    { art: "bike", top: "6%", side: "right", tilt: -8, float: true },
    { art: "shop", top: "27%", side: "left", tilt: 7 },
    { art: "cart", top: "52%", side: "right", tilt: -9, float: true },
    { art: "parcel", top: "76%", side: "left", tilt: 8 },
  ],
  categories: [
    { art: "medicines", top: "8%", side: "left", tilt: -6 },
    { art: "truck", top: "32%", side: "right", tilt: 10, float: true },
    { art: "shopper", top: "58%", side: "left", tilt: 6 },
    { art: "walker", top: "80%", side: "right", tilt: -7 },
  ],
  search: [
    { art: "map", top: "10%", side: "right", tilt: -10 },
    { art: "shopper", top: "40%", side: "left", tilt: 7, float: true },
    { art: "parcel", top: "70%", side: "right", tilt: -6 },
  ],
  shop: [
    { art: "shop", top: "8%", side: "right", tilt: 8 },
    { art: "cart", top: "36%", side: "left", tilt: -8, float: true },
    { art: "truck", top: "62%", side: "right", tilt: 9 },
    { art: "medicines", top: "84%", side: "left", tilt: -5 },
  ],
  offers: [
    { art: "parcel", top: "7%", side: "left", tilt: -9 },
    { art: "bike", top: "30%", side: "right", tilt: 8, float: true },
    { art: "walker", top: "56%", side: "left", tilt: 6 },
    { art: "map", top: "80%", side: "right", tilt: -10, float: true },
  ],
  auth: [
    { art: "bike", top: "30%", side: "left", tilt: 8, float: true },
    { art: "medicines", top: "48%", side: "right", tilt: -8 },
    { art: "cart", top: "66%", side: "left", tilt: -7, float: true },
    { art: "parcel", top: "84%", side: "right", tilt: 9 },
  ],
};

const DEFAULT_WIDTH = 128;
const EDGE_OFFSET = -44;

function Drawing({ item, animate }: { item: Placement; animate: boolean }) {
  const art = ART[item.art];
  const width = item.width ?? DEFAULT_WIDTH;
  const drift = useSharedValue(0);
  const floats = item.float === true && animate;

  useEffect(() => {
    if (!floats) {
      drift.value = 0;
      return;
    }
    drift.value = withRepeat(
      withTiming(-8, { duration: 6000, easing: Easing.inOut(Easing.ease) }),
      -1,
      true,
    );
  }, [floats, drift]);

  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: drift.value }, { rotate: `${item.tilt}deg` }],
  }));

  return (
    <Animated.View
      style={[
        {
          position: "absolute",
          top: item.top,
          width,
          height: width / art.ratio,
          opacity: item.opacity ?? 0.1,
          [item.side]: EDGE_OFFSET,
        },
        style,
      ]}
    >
      <Image source={art.source} style={StyleSheet.absoluteFill} contentFit="contain" />
    </Animated.View>
  );
}

export function LineArt({ preset }: { preset: Preset }) {
  const reduced = useReducedMotion();
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, { overflow: "hidden" }]}
    >
      {PRESETS[preset].map((item) => (
        <Drawing key={`${item.art}-${item.side}`} item={item} animate={!reduced} />
      ))}
    </View>
  );
}
