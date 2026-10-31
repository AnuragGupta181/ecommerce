import { router } from "expo-router";
import { BadgeIndianRupee } from "lucide-react-native";
import { FlatList, Pressable, RefreshControl, StyleSheet, View } from "react-native";
import { Screen } from "@/components/ui/screen";
import { StackHeader } from "@/components/ui/stack-header";
import { EmptyState, ErrorState, Loading } from "@/components/ui/state-view";
import { Text } from "@/components/ui/text";
import { useMembershipPurchases, useMemberships } from "@/hooks/use-account";
import { formatDate, formatINR } from "@/lib/format";
import { purchaseStatus } from "@/lib/membership";
import { colors, radius, spacing } from "@/lib/theme";

const ENTRY_LABEL = { JOIN: "Joined", SPEND: "Spent", RETURN: "Back from an order", REFUND: "Refunded", EXPIRE: "Bonus expired" } as const;

/** Memberships the customer bought at shops; each one works only at its own shop. */
export default function MembershipsScreen() {
  const memberships = useMemberships();
  const purchases = useMembershipPurchases();
  const waiting = purchases.data?.filter((purchase) => purchase.status === "PENDING" || purchase.status === "CLAIMED") ?? [];

  return (
    <Screen backdrop="offers">
      <StackHeader title="Shop memberships" />
      {memberships.isPending ? (
        <Loading />
      ) : memberships.isError ? (
        <ErrorState error={memberships.error} onRetry={() => memberships.refetch()} />
      ) : (
        <FlatList
          refreshControl={<RefreshControl refreshing={memberships.isRefetching} onRefresh={() => memberships.refetch()} tintColor={colors.brand600} />}
          data={memberships.data}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          ListHeaderComponent={
            waiting.length ? (
              <View style={styles.waiting}>
                {waiting.map((purchase) => {
                  const status = purchaseStatus(purchase);
                  return (
                    <Pressable key={purchase.id} accessibilityRole="button" accessibilityLabel={status.title} onPress={() => router.push(`/membership/${purchase.id}`)} style={styles.waitingCard}>
                      <Text variant="small" color={colors.ink700}>
                        {purchase.vendor.shopName} · {purchase.plan.name}
                      </Text>
                      <Text variant="h3">{status.title}</Text>
                      <Text variant="small" color={colors.ink700}>
                        {status.body}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null
          }
          ListEmptyComponent={<EmptyState icon={BadgeIndianRupee} title="No memberships yet" description="Buy one from a shop's page, or ask at the shop. It is linked to the phone number on your account." />}
          renderItem={({ item }) => (
            <View style={styles.card}>
              <Text variant="small" color={colors.ink700}>
                {item.vendor.shopName} · {item.plan.name}
              </Text>
              <Text variant="display">{formatINR(item.depositBalance + item.bonusBalance)}</Text>
              <Text variant="small" color={colors.ink700}>
                {formatINR(item.depositBalance)} deposit (yours, refundable at the shop)
                {item.bonusBalance ? ` + ${formatINR(item.bonusBalance)} bonus until ${formatDate(item.endsAt)}` : ""}
                {item.status === "EXPIRED" ? ". Membership ended; the deposit can still be spent." : ""}
              </Text>
              <Text variant="small" color={colors.ink500}>
                The bonus pays up to 10% of each bill.
              </Text>
              {item.entries.slice(0, 5).map((entry) => (
                <View key={entry.id} style={styles.entry}>
                  <Text variant="small" color={colors.ink700}>
                    {ENTRY_LABEL[entry.type]} · {formatDate(entry.createdAt)}
                  </Text>
                  <Text variant="small" color={entry.depositDelta + entry.bonusDelta >= 0 ? colors.success : colors.ink900}>
                    {entry.depositDelta + entry.bonusDelta >= 0 ? "+" : "−"}
                    {formatINR(Math.abs(entry.depositDelta + entry.bonusDelta))}
                  </Text>
                </View>
              ))}
            </View>
          )}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { padding: spacing.lg, gap: spacing.md },
  waiting: { gap: spacing.md, marginBottom: spacing.md },
  waitingCard: { backgroundColor: colors.surface, borderRadius: radius.card, borderWidth: 1, borderColor: colors.line, padding: spacing.lg, gap: spacing.xs },
  card: { backgroundColor: colors.brand100, borderRadius: radius.card, padding: spacing.xl, gap: spacing.xs },
  entry: { flexDirection: "row", justifyContent: "space-between", borderTopWidth: 1, borderTopColor: colors.line, paddingTop: spacing.xs },
});
