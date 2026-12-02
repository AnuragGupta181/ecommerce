import { router } from "expo-router";
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from "react-native-reanimated";
import { PressScale } from "@/components/ui/press-scale";
import { Text } from "@/components/ui/text";
import { useCartCount } from "@/hooks/use-cart";
import { colors, fonts, shadow } from "@/lib/theme";

const STRIPES = 8;

/**
 * The woven basket from the web store, floating above the tab bar on the right. It replaces the
 * old Cart tab; the parent hides it on the basket screen itself.
 */
export function FloatingBasket({ bottom }: { bottom: number }) {
  const count = useCartCount().data ?? 0;
  const items = count === 1 ? "1 item" : `${count} items`;
  return (
    <View style={[styles.float, { bottom }]} pointerEvents="box-none">
      <PressScale
        accessibilityRole="button"
        accessibilityLabel={`Basket, ${items}`}
        onPress={() => router.navigate("/cart")}
        style={styles.target}
      >
        <View style={styles.handle} />
        <View style={styles.body}>
          {/* Navy and mid-blue weave, as on web; the word sits on a solid strip for AA. */}
          <View style={styles.weave}>
            {Array.from({ length: STRIPES }, (_, i) => (
              <View key={i} style={[styles.stripe, { backgroundColor: i % 2 ? colors.brand400 : colors.brand500 }]} />
            ))}
          </View>
          <View style={styles.label}>
            <Text style={styles.labelText} color={colors.onBrand}>
              Basket
            </Text>
          </View>
        </View>
        <CountBubble count={count} />
      </PressScale>
    </View>
  );
}

/** Pops (1 > 1.2 > 1 over 0.28 s) whenever the count changes; still under reduced motion. */
function CountBubble({ count }: { count: number }) {
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);
  const popStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  useEffect(() => {
    if (reduced) return;
    scale.set(withSequence(withTiming(1.2, { duration: 140 }), withTiming(1, { duration: 140 })));
  }, [count, reduced, scale]);

  return (
    <Animated.View style={[styles.badge, popStyle]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Text color={colors.onBrand} style={styles.badgeText}>
        {count > 99 ? "99+" : count}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  float: { position: "absolute", right: 16, zIndex: 40 },
  target: { minWidth: 72, minHeight: 56, alignItems: "center", justifyContent: "flex-end", paddingTop: 12, ...shadow.float },
  handle: {
    position: "absolute",
    top: 2,
    left: 16,
    right: 16,
    height: 14,
    borderWidth: 3,
    borderBottomWidth: 0,
    borderColor: colors.brand500,
    borderTopLeftRadius: 999,
    borderTopRightRadius: 999,
  },
  body: {
    width: 64,
    height: 36,
    borderWidth: 3,
    borderColor: colors.brand500,
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  weave: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, flexDirection: "row" },
  stripe: { flex: 1 },
  label: { backgroundColor: colors.brand500, borderRadius: 4, paddingHorizontal: 4 },
  labelText: { fontFamily: fonts.bodyBold, fontSize: 11, lineHeight: 16 },
  badge: {
    position: "absolute",
    top: 0,
    right: -2,
    minWidth: 24,
    height: 24,
    borderRadius: 12,
    paddingHorizontal: 4,
    borderWidth: 2,
    borderColor: colors.surface,
    backgroundColor: colors.danger,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { fontFamily: fonts.bodyBold, fontSize: 11, lineHeight: 14 },
});
