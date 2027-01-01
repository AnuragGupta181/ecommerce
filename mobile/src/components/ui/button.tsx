import { useState, type ReactNode } from "react";
import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { colors, radius } from "@/lib/theme";
import { PressScale } from "./press-scale";
import { Text } from "./text";

type Variant = "primary" | "secondary" | "outline" | "ghost" | "danger";

const fills: Record<Variant, { bg: string; fg: string; pressed: string; border?: string }> = {
  // White on navy (brand-500) is AA; pressed goes darker, never lighter.
  primary: { bg: colors.brand500, fg: colors.onBrand, pressed: colors.brand600 },
  secondary: { bg: colors.brand100, fg: colors.brand500, pressed: colors.brand200 },
  outline: { bg: colors.surface, fg: colors.brand500, pressed: colors.brand50, border: colors.line },
  ghost: { bg: "transparent", fg: colors.brand500, pressed: colors.brand100 },
  danger: { bg: colors.surface, fg: colors.danger, pressed: colors.dangerSoft, border: colors.line },
};

// Disabled stays readable: a pale fill with ink500 text (about 5:1) instead of a faded copy of the variant.
const DISABLED = { bg: colors.brand100, fg: colors.ink500, border: colors.line };

type ButtonProps = {
  title: string;
  /** For screen readers, when the title alone does not say enough. */
  accessibilityLabel?: string;
  onPress?: () => void;
  variant?: Variant;
  loading?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
  small?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Button({ title, accessibilityLabel, onPress, variant = "primary", loading, disabled, icon, small, style }: ButtonProps) {
  const [pressed, setPressed] = useState(false);
  const fill = fills[variant];
  // A disabled button turns pale with readable text; a loading one keeps its colour.
  const off = !!disabled && !loading;
  const bg = off ? (variant === "ghost" ? "transparent" : DISABLED.bg) : pressed ? fill.pressed : fill.bg;
  const fg = off ? DISABLED.fg : fill.fg;
  const border = off ? (variant === "ghost" ? "transparent" : DISABLED.border) : (fill.border ?? bg);
  return (
    <PressScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !!(disabled || loading), busy: !!loading }}
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      disabled={disabled || loading}
      style={[styles.base, small && styles.small, { backgroundColor: bg, borderColor: border }, style]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.row}>
          {icon}
          <Text variant={small ? "small" : "h3"} color={fg}>
            {title}
          </Text>
        </View>
      )}
    </PressScale>
  );
}

const styles = StyleSheet.create({
  base: { height: 48, borderRadius: radius.control, borderWidth: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 18 },
  small: { height: 34, paddingHorizontal: 12 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
});
