import { BadgeIndianRupee } from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "@/components/ui/text";
import { membershipOffer } from "@/lib/membership";
import { colors, radius, spacing } from "@/lib/theme";
import type { MembershipPlanOffer } from "@/lib/types";

/** Memberships a shop sells. Tapping one starts paying the shop's UPI; the shop confirms the money. */
export function MembershipPlans({ plans, shopName, onSelect, busyId }: { plans: MembershipPlanOffer[]; shopName: string; onSelect: (plan: MembershipPlanOffer) => void; busyId?: string | null }) {
  if (plans.length === 0) return null;
  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Text variant="h2">Shop membership</Text>
        <Text variant="small" color={colors.ink500}>
          Pay once, spend it at {shopName}
        </Text>
      </View>
      <View style={styles.list}>
        {plans.map((plan) => {
          const offer = membershipOffer(plan);
          return (
            <Pressable
              key={plan.id}
              accessibilityRole="button"
              accessibilityLabel={`${plan.name} membership, ${offer.headline}`}
              disabled={busyId !== null && busyId !== undefined}
              onPress={() => onSelect(plan)}
              style={({ pressed }) => [styles.card, pressed && styles.pressed]}
            >
              <View style={styles.title}>
                <BadgeIndianRupee size={18} color={colors.ink900} />
                <Text variant="h3">{plan.name}</Text>
              </View>
              <Text variant="h2">{offer.headline}</Text>
              {offer.bonusLine ? (
                <Text variant="small" color={colors.ink700}>
                  {offer.bonusLine}
                </Text>
              ) : null}
              <Text variant="small" color={colors.ink900} style={styles.cta}>
                {busyId === plan.id ? "Opening…" : "Tap to buy"}
              </Text>
            </Pressable>
          );
        })}
        <Text variant="small" color={colors.ink500}>
          Pay the shop by UPI; the shop starts your membership once it sees the money. Your deposit is yours and refundable at the shop. The bonus pays up to 10% of each bill. You can also join at the shop counter.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.md },
  header: { paddingHorizontal: spacing.lg, gap: 2 },
  list: { paddingHorizontal: spacing.lg, gap: spacing.md },
  card: { backgroundColor: colors.brand100, borderRadius: radius.card, padding: spacing.lg, gap: spacing.xs },
  pressed: { transform: [{ scale: 0.98 }] },
  title: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  cta: { fontWeight: "700", marginTop: spacing.xs },
});
