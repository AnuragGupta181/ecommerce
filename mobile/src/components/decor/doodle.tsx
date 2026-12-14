import { Image } from "expo-image";
import { StyleSheet, View } from "react-native";

/**
 * Hand-drawn ballpoint doodles, the same files the web store uses (web/public/illustrations/doodles,
 * briefs in docs/design/illustration-prompts.md). Transparent 1600 x 1200 WebP, bundled so empty
 * states never wait on the network. Decoration only, so screen readers skip it.
 */
const DOODLES = {
  forgotPassword: require("../../../assets/doodles/forgot-password.webp"),
  emptyBasket: require("../../../assets/doodles/empty-basket.webp"),
  emptyWishlist: require("../../../assets/doodles/empty-wishlist.webp"),
  emptyOrders: require("../../../assets/doodles/empty-orders.webp"),
  noResults: require("../../../assets/doodles/no-results.webp"),
  notFound: require("../../../assets/doodles/not-found.webp"),
} as const;

export type DoodleName = keyof typeof DOODLES;

export function Doodle({ name, width = 240 }: { name: DoodleName; width?: number }) {
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.box, { width, maxWidth: "100%" }]}
    >
      <Image source={DOODLES[name]} style={StyleSheet.absoluteFill} contentFit="contain" accessible={false} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { aspectRatio: 4 / 3, alignSelf: "center" },
});
