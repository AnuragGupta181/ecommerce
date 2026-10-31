import { BadgeIndianRupee } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { Text } from "@/components/ui/text";
import { membershipOffer } from "@/lib/membership";
import { colors, radius, spacing } from "@/lib/theme";
import type { MembershipPlanOffer } from "@/lib/types";

/** Memberships a shop sells at its counter. Buying happens at the shop, so this section only explains. */
export function MembershipPlans({ plans, shopName }: { plans: MembershipPlanOffer[]; shopName: string }) {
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
            <View key={plan.id} style={styles.card}>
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
            </View>
          );
        })}
        <Text variant="small" color={colors.ink500}>
          Your deposit is yours and refundable at the shop. The bonus pays up to 10% of each bill. To join, ask at the shop counter with the phone number on your account.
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
  title: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
});
