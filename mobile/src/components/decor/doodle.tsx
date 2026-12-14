import { Image } from "expo-image";
import { StyleSheet, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";

/**
 * Hand-drawn ballpoint doodles, the same files the web store uses (web/public/illustrations/doodles,
 * briefs in docs/design/illustration-prompts.md). Transparent 1600 x 1200 WebP, bundled so empty
 * states never wait on the network. Decoration only, so screen readers skip it.
 * The onboarding ones are short animated WebP loops (8 fps); under reduced motion they hold frame 0.
 */
const DOODLES = {
  forgotPassword: require("../../../assets/doodles/forgot-password.webp"),
  emptyBasket: require("../../../assets/doodles/empty-basket.webp"),
  emptyWishlist: require("../../../assets/doodles/empty-wishlist.webp"),
  emptyOrders: require("../../../assets/doodles/empty-orders.webp"),
  noResults: require("../../../assets/doodles/no-results.webp"),
  notFound: require("../../../assets/doodles/not-found.webp"),
  onboardingStore: require("../../../assets/doodles/onboarding-store.webp"),
  onboardingDelivery: require("../../../assets/doodles/onboarding-delivery.webp"),
  onboardingCoins: require("../../../assets/doodles/onboarding-coins.webp"),
} as const;

export type DoodleName = keyof typeof DOODLES;

export function Doodle({ name, width = 240 }: { name: DoodleName; width?: number }) {
  const reduced = useReducedMotion();
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.box, { width, maxWidth: "100%" }]}
    >
      <Image source={DOODLES[name]} style={StyleSheet.absoluteFill} contentFit="contain" autoplay={!reduced} accessible={false} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { aspectRatio: 4 / 3, alignSelf: "center" },
});
