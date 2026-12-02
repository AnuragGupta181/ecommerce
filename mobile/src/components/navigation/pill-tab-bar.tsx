import { forwardRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import type { TabTriggerSlotProps } from "expo-router/ui";
import { TabIcon, type TabIconName } from "@/components/navigation/tab-icon";
import { Text } from "@/components/ui/text";
import { colors, radius, shadow } from "@/lib/theme";

type PillTabProps = TabTriggerSlotProps & { icon: TabIconName; label: string };

/** The active tab expands into a soft blue capsule with its label; inactive tabs show the icon only. */
export const PillTab = forwardRef<View, PillTabProps>(function PillTab(
  { icon, label, isFocused, style: _style, onPress, ...props },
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
      <TabIcon name={icon} size={22} color={isFocused ? colors.brand500 : colors.ink500} strokeWidth={isFocused ? 2.25 : 1.75} playKey={taps} />
      {isFocused ? <Text variant="h3" color={colors.brand500}>{label}</Text> : null}
    </Pressable>
  );
});

/** Tab height 48 + padding 6 x 2 + border 1 x 2; the floating basket sits just above it. */
export const PILL_BAR_HEIGHT = 62;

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
});

/** Bottom padding tab screens add so content scrolls clear of the floating bar. */
export const TAB_BAR_CLEARANCE = 112;

/** Tab screens that show the floating basket scroll a little further so it never covers the end. */
export const BASKET_CLEARANCE = TAB_BAR_CLEARANCE + 64;
