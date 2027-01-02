import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { colors, radius, spacing } from "@/lib/theme";
import { Text } from "./text";

/** Radio-style row used in sheets and checkout; `multiple` makes it a checkbox. */
export function OptionRow({ label, description, selected, onPress, right, multiple }: { label: string; description?: string; selected: boolean; onPress: () => void; right?: ReactNode; multiple?: boolean }) {
  return (
    <Pressable
      accessibilityRole={multiple ? "checkbox" : "radio"}
      accessibilityState={multiple ? { checked: selected } : { selected }}
      onPress={onPress}
      style={({ pressed }) => [styles.row, selected && styles.selected, pressed && styles.pressed]}
    >
      <View style={[styles.radio, multiple && styles.square, selected && styles.radioOn]}>{selected ? <View style={[styles.dot, multiple && styles.squareDot]} /> : null}</View>
      <View style={styles.text}>
        <Text variant="h3">{label}</Text>
        {description ? (
          <Text variant="small" color={colors.ink500}>
            {description}
          </Text>
        ) : null}
      </View>
      {right}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, borderRadius: radius.control, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  selected: { borderColor: colors.brand500, backgroundColor: colors.brand50 },
  pressed: { opacity: 0.85 },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: colors.ink300, alignItems: "center", justifyContent: "center" },
  radioOn: { borderColor: colors.ink900 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.ink900 },
  square: { borderRadius: 5 },
  squareDot: { borderRadius: 2 },
  text: { flex: 1, gap: 2 },
});
