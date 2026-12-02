import { forwardRef, useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming } from "react-native-reanimated";
import type { TabTriggerSlotProps } from "expo-router/ui";
import { TabIcon, type TabIconName } from "@/components/navigation/tab-icon";
import { Text } from "@/components/ui/text";
import { colors, radius, shadow } from "@/lib/theme";

type PillTabProps = TabTriggerSlotProps & { icon: TabIconName; label: string; badge?: number };

/** The active tab expands into a soft blue capsule with its label; inactive tabs show the icon only. */
export const PillTab = forwardRef<View, PillTabProps>(function PillTab(
  { icon, label, badge, isFocused, style: _style, onPress, ...props },
  ref
) {
  // Bumped on every tap so the icon redraws even when the tab is already active.
  const [taps, setTaps] = useState(0);
  return (
    <Pressable
      ref={ref}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: isFocused }}
      {...props}
      onPress={(e) => {
        setTaps((n) => n + 1);
        onPress?.(e);
      }}
      style={({ pressed }) => [styles.tab, isFocused && styles.active, pressed && styles.pressed]}
    >
      <View>
        <TabIcon name={icon} size={22} color={isFocused ? colors.brand500 : colors.ink500} strokeWidth={isFocused ? 2.25 : 1.75} playKey={taps} />
        {badge ? <CountBubble count={badge} /> : null}
      </View>
      {isFocused ? <Text variant="h3" color={colors.brand500}>{label}</Text> : null}
    </Pressable>
  );
});

/** Basket count; pops (1 > 1.25 > 1 over 0.28 s) whenever the number changes. */
function CountBubble({ count }: { count: number }) {
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);
  const popStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  useEffect(() => {
    if (reduced) return;
    scale.set(withSequence(withTiming(1.25, { duration: 110 }), withTiming(1, { duration: 170 })));
  }, [count, reduced, scale]);

  return (
    <Animated.View style={[styles.badge, popStyle]}>
      <Text variant="small" color={colors.onBrand} style={styles.badgeText}>
        {count > 9 ? "9+" : count}
      </Text>
    </Animated.View>
  );
}

export const pillBarStyles = StyleSheet.create({
  bar: {
    position: "absolute",
    left: 12,
    right: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 6,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    ...shadow.float,
  },
});

const styles = StyleSheet.create({
  tab: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, height: 48, paddingHorizontal: 12, borderRadius: radius.pill },
  active: { backgroundColor: colors.brand100, paddingHorizontal: 18 },
  pressed: { transform: [{ scale: 0.97 }] },
  badge: {
    position: "absolute",
    top: -6,
    right: -10,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: colors.danger,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { fontSize: 10, lineHeight: 12 },
});

/** Bottom padding tab screens add so content scrolls clear of the floating bar. */
export const TAB_BAR_CLEARANCE = 112;
