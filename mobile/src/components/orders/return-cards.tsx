import { Alert, StyleSheet, View } from "react-native";
import { DirectionsButton } from "@/components/shop/directions-button";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Text } from "@/components/ui/text";
import { useCancelReturn } from "@/hooks/use-orders";
import { errorMessage } from "@/lib/api";
import { formatDistance } from "@/lib/geo";
import { returnOutcome } from "@/lib/returns";
import { colors, fonts, radius, spacing } from "@/lib/theme";
import type { OrderDetail } from "@/lib/types";

const TONE = { good: colors.success, bad: colors.danger, moving: colors.ink900 };

/** Every return of an order: the open one with its code and the way to the shop, then how the others ended. */
export function ReturnCards({ order }: { order: OrderDetail }) {
  const cancel = useCancelReturn();
  const shopName = order.vendor?.shopName ?? "The shop";
  const distance = formatDistance(order.distanceKm);

  const askCancel = () =>
    Alert.alert("Cancel this return?", "You keep the item. You can ask again while there is time.", [
      { text: "Keep it", style: "cancel" },
      { text: "Cancel return", style: "destructive", onPress: () => cancel.mutate(order.id, { onError: (error) => Alert.alert("Couldn't cancel", errorMessage(error)) }) },
    ]);

  return order.returns?.map((row) => {
    const outcome = returnOutcome(row, shopName);
    return (
      <Card key={row.id} title={outcome.title}>
        <Text variant="small" color={colors.ink500}>
          {row.items.map((line) => `${line.quantity} × ${order.items.find((item) => item.id === line.orderItemId)?.productName ?? "Item"}`).join(", ")}
        </Text>
        {row.code ? (
          <View style={styles.codeBox}>
            <Text variant="small" color={colors.ink700}>
              Show this code at the counter
            </Text>
            <Text style={styles.code} accessibilityLabel={`Return code ${row.code.split("").join(" ")}`}>
              {row.code}
            </Text>
          </View>
        ) : null}
        <Text color={TONE[outcome.tone]}>{outcome.body}</Text>
        {row.status === "OPEN" ? (
          <>
            {order.shopCounter ? (
              <Text color={colors.ink700}>
                {shopName}, {order.shopCounter.address}
                {distance ? ` (${distance} from your delivery address)` : ""}
              </Text>
            ) : null}
            <DirectionsButton point={order.shopCounter?.point} name={shopName} />
            <Button title="Cancel return" variant="outline" small loading={cancel.isPending} onPress={askCancel} style={styles.cancel} />
          </>
        ) : null}
      </Card>
    );
  });
}

const styles = StyleSheet.create({
  codeBox: { alignItems: "center", backgroundColor: colors.brand100, borderRadius: radius.card, paddingVertical: spacing.md, gap: 4 },
  code: { fontSize: 36, lineHeight: 42, letterSpacing: 8, fontFamily: fonts.extrabold, color: colors.ink900 },
  cancel: { alignSelf: "flex-start" },
});
