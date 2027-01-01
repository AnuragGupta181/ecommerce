import { Alert, Linking, StyleSheet, View } from "react-native";
import { DirectionsButton } from "@/components/shop/directions-button";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Text } from "@/components/ui/text";
import { useAddresses } from "@/hooks/use-account";
import { useClaimUpiPayment, useDeliverInstead } from "@/hooks/use-orders";
import { errorMessage } from "@/lib/api";
import { formatINR } from "@/lib/format";
import { colors, fonts, radius, spacing } from "@/lib/theme";
import type { OrderDetail } from "@/lib/types";
import { amountDue, upiLink } from "@/lib/upi";

/** A pickup order: the code to show at the counter, paying the shop by UPI, or switching to delivery. */
export function PickupCard({ order }: { order: OrderDetail }) {
  const pickup = order.pickup;
  const claim = useClaimUpiPayment();
  const deliver = useDeliverInstead();
  const addresses = useAddresses();
  if (!pickup) return null;
  const shopName = order.vendor?.shopName ?? "the shop";

  function payByUpi() {
    if (!pickup?.shopUpi) return;
    void Linking.openURL(upiLink({ upiId: pickup.shopUpi, payee: shopName, amount: amountDue(order), note: order.orderNumber })).catch(() => Alert.alert("No UPI app found", `Pay ${formatINR(amountDue(order))} to ${pickup.shopUpi} and tap "I have paid".`));
  }

  function confirmPaid() {
    claim.mutate({ id: order.id }, { onError: (error) => Alert.alert("Couldn't update", errorMessage(error)) });
  }

  function askDelivery() {
    const options = (addresses.data ?? []).slice(0, 3);
    if (options.length === 0) return Alert.alert("Add an address", "Add a delivery address in your account first.");
    const note = pickup?.paid ? "It is paid, so delivery is free." : "You pay on delivery, with the shop's delivery fee.";
    Alert.alert("Deliver instead?", `A delivery partner brings it to you. ${note}`, [
      ...options.map((address) => ({
        text: `${address.line1}, ${address.city}`,
        onPress: () => deliver.mutate({ id: order.id, addressId: address.id }, { onError: (error) => Alert.alert("Couldn't change to delivery", errorMessage(error)) }),
      })),
      { text: "Keep pickup", style: "cancel" as const },
    ]);
  }

  return (
    <Card title="Pickup at the shop">
      {pickup.code ? (
        <View style={styles.codeBox}>
          <Text variant="small" color={colors.ink700}>
            Show this code at the counter
          </Text>
          <Text style={styles.code} accessibilityLabel={`Pickup code ${pickup.code.split("").join(" ")}`}>
            {pickup.code}
          </Text>
        </View>
      ) : null}
      {pickup.shopAddress ? (
        <Text color={colors.ink700}>
          {shopName}, {pickup.shopAddress}
        </Text>
      ) : null}
      <DirectionsButton point={pickup.shopPoint} name={shopName} />
      <Text variant="small" color={pickup.paid ? colors.success : colors.ink500}>
        {pickup.paid ? "Paid" : pickup.paymentClaimed ? "You said you paid by UPI. The shop will confirm." : `Pay ${formatINR(amountDue(order))} at the shop${pickup.shopUpi ? ", or by UPI now" : ""}.`}
      </Text>
      <View style={styles.actions}>
        {order.actions.canClaimUpi && pickup.shopUpi && !pickup.paymentClaimed ? (
          <>
            <Button title={`Pay ${formatINR(amountDue(order))} by UPI`} small onPress={payByUpi} />
            <Button title="I have paid" variant="outline" small loading={claim.isPending} onPress={confirmPaid} />
          </>
        ) : null}
        {order.actions.canDeliverInstead ? <Button title="Can't come? Deliver instead" variant="outline" small loading={deliver.isPending} onPress={askDelivery} /> : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  codeBox: { alignItems: "center", backgroundColor: colors.brand100, borderRadius: radius.card, paddingVertical: spacing.md, gap: 4 },
  code: { fontSize: 36, lineHeight: 42, letterSpacing: 8, fontFamily: fonts.extrabold, color: colors.ink900 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
});
