import { router } from "expo-router";
import { Pause, Play, Store } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { OfferBadge, shopLabel, shopMeta } from "@/components/shop/shop-status";
import { PressScale } from "@/components/ui/press-scale";
import { Text } from "@/components/ui/text";
import { formatINR } from "@/lib/format";
import { colors, radius, spacing } from "@/lib/theme";
import type { Shop } from "@/lib/types";

const STEP_MS = 3500;
const CARD_WIDTH = 180;
const GAP = spacing.md;

/**
 * Nearby shops as a row that moves on by itself, one card every 3.5 s. It stops while the
 * shopper touches or drags it, has a pause button (WCAG 2.2.2), and never moves under reduced motion.
 */
export function NearbyShops({ shops }: { shops: Shop[] }) {
  const reduced = useReducedMotion();
  const scroller = useRef<ScrollView>(null);
  const offset = useRef(0);
  const viewport = useRef(0);
  const [paused, setPaused] = useState(false);
  const [touching, setTouching] = useState(false);

  useEffect(() => {
    if (paused || touching || reduced || shops.length < 2) return;
    const id = setInterval(() => {
      const contentWidth = shops.length * (CARD_WIDTH + GAP) - GAP + spacing.lg * 2;
      if (contentWidth <= viewport.current) return;
      const atEnd = offset.current + viewport.current >= contentWidth - 4;
      const next = atEnd ? 0 : offset.current + CARD_WIDTH + GAP;
      scroller.current?.scrollTo({ x: next, animated: true });
    }, STEP_MS);
    return () => clearInterval(id);
  }, [paused, touching, reduced, shops.length]);

  if (shops.length === 0) return null;
  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Text variant="h2">Shops near you</Text>
        {!reduced && shops.length > 1 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={paused ? "Play shop carousel" : "Pause shop carousel"}
            onPress={() => setPaused((value) => !value)}
            style={styles.toggle}
          >
            {paused ? <Play size={18} color={colors.ink700} /> : <Pause size={18} color={colors.ink700} />}
          </Pressable>
        ) : null}
      </View>
      <ScrollView
        ref={scroller}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.rail}
        scrollEventThrottle={32}
        onLayout={(event) => {
          viewport.current = event.nativeEvent.layout.width;
        }}
        onScroll={(event) => {
          offset.current = event.nativeEvent.contentOffset.x;
        }}
        onTouchStart={() => setTouching(true)}
        onTouchEnd={() => setTouching(false)}
        onTouchCancel={() => setTouching(false)}
        onScrollBeginDrag={() => setTouching(true)}
        onScrollEndDrag={() => setTouching(false)}
      >
        {shops.map((shop) => (
          <PressScale
            key={shop.branchId}
            accessibilityRole="button"
            accessibilityLabel={shop.vendorName}
            onPress={() => router.push(`/shop/${shop.vendorSlug}`)}
            style={styles.card}
          >
            <View style={styles.icon}>
              <Store size={20} color={colors.brand500} />
            </View>
            <Text variant="h3" numberOfLines={1}>
              {shop.vendorName}
            </Text>
            <Text variant="small" color={colors.ink500} numberOfLines={1}>
              {shopMeta(shop, formatINR)}
            </Text>
            <OfferBadge label={shopLabel(shop)} />
          </PressScale>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.xs },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: spacing.lg },
  toggle: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  rail: { paddingHorizontal: spacing.lg, gap: GAP },
  card: { width: CARD_WIDTH, backgroundColor: colors.surface, borderRadius: radius.card, borderWidth: 1, borderColor: colors.line, padding: spacing.md, gap: 4 },
  icon: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.brand100, alignItems: "center", justifyContent: "center", marginBottom: 4 },
});
