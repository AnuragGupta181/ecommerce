import { Alert, Linking, StyleSheet, View } from "react-native";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Text } from "@/components/ui/text";
import { useClaimUpiPayment } from "@/hooks/use-orders";
import { errorMessage } from "@/lib/api";
import { formatINR } from "@/lib/format";
import { colors, spacing } from "@/lib/theme";
import type { OrderDetail } from "@/lib/types";
import { amountDue, upiLink } from "@/lib/upi";

/** A delivery paid to the shop's UPI first: the shop sends it once the money arrives. */
export function UpiFirstCard({ order }: { order: OrderDetail }) {
  const upi = order.upiToShop;
  const claim = useClaimUpiPayment();
  if (!upi) return null;
  const shopName = order.vendor?.shopName ?? "the shop";

  function pay() {
    if (!upi?.shopUpi) return;
    void Linking.openURL(upiLink({ upiId: upi.shopUpi, payee: shopName, amount: amountDue(order), note: order.orderNumber })).catch(() => Alert.alert("No UPI app found", `Pay ${formatINR(amountDue(order))} to ${upi.shopUpi} and tap "I have paid".`));
  }

  return (
    <Card title="Pay the shop by UPI">
      <Text variant="small" color={upi.paid ? colors.success : colors.ink500}>
        {upi.paid ? "Paid. The shop is sending your order." : upi.paymentClaimed ? "You said you paid. The shop sends your order once it sees the money." : `Pay ${formatINR(amountDue(order))} to ${shopName}. Your order leaves once the shop sees the money.`}
      </Text>
      {order.actions.canClaimUpi && upi.shopUpi && !upi.paymentClaimed ? (
        <View style={styles.actions}>
          <Button title={`Pay ${formatINR(amountDue(order))} by UPI`} small onPress={pay} />
          <Button title="I have paid" variant="outline" small loading={claim.isPending} onPress={() => claim.mutate({ id: order.id }, { onError: (error) => Alert.alert("Couldn't update", errorMessage(error)) })} />
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
});
