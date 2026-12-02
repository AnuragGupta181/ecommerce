import { ChevronDown, MapPin } from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "@/components/ui/text";
import { useDeliveryLocation } from "@/hooks/use-location";
import { colors, radius, spacing } from "@/lib/theme";

/** "Delivering to Hebbal 560024 ▾": prices, shops and fees all follow this choice. */
export function LocationBar({ compact = false, onPress }: { compact?: boolean; onPress: () => void }) {
  const location = useDeliveryLocation();

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={location ? `Change delivery location, ${location.label}` : "Choose your location"} onPress={onPress} style={({ pressed }) => [compact ? styles.compact : styles.bar, pressed && styles.pressed]}>
      <MapPin size={16} color={colors.ink900} />
      <View style={compact ? styles.shortText : styles.text}>
        {!compact && <Text variant="small" color={colors.ink500}>
          Delivering to
        </Text>}
        <Text variant={compact ? "small" : "h3"} numberOfLines={1}>
          {location?.label ?? "Choose your location"}
        </Text>
      </View>
      <ChevronDown size={18} color={colors.ink700} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.control, backgroundColor: colors.brand100 },
  compact: { minHeight: 44, alignSelf: "flex-start", maxWidth: "100%", flexDirection: "row", alignItems: "center", gap: spacing.xs },
  pressed: { opacity: 0.85 },
  shortText: { flexShrink: 1 },
  text: { flex: 1 },
});
