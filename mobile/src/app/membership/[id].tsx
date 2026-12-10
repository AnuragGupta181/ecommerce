import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert, Linking, ScrollView, StyleSheet, View } from "react-native";
import { KeyboardAvoider } from "@/components/ui/keyboard-avoider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Screen } from "@/components/ui/screen";
import { StackHeader } from "@/components/ui/stack-header";
import { ErrorState, Loading } from "@/components/ui/state-view";
import { Text } from "@/components/ui/text";
import { useCancelMembershipPurchase, useClaimMembershipPurchase, useMembershipPurchases } from "@/hooks/use-account";
import { goBack } from "@/lib/navigation";
import { errorMessage } from "@/lib/api";
import { formatINR } from "@/lib/format";
import { durationLabel, purchaseStatus } from "@/lib/membership";
import { colors, spacing } from "@/lib/theme";
import { upiLink } from "@/lib/upi";

/** Paying for a shop membership: the shop's UPI, then "I have paid", then the shop confirms. */
export default function MembershipPurchaseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const purchases = useMembershipPurchases();
  const claim = useClaimMembershipPurchase();
  const cancel = useCancelMembershipPurchase();
  const [reference, setReference] = useState("");

  const purchase = purchases.data?.find((item) => item.id === id);
  if (purchases.isPending || purchases.isError || !purchase) {
    return (
      <Screen backdrop="offers">
        <StackHeader title="Membership" />
        {purchases.isPending ? <Loading layout="detail" /> : <ErrorState error={purchases.error ?? new Error("We could not find this purchase.")} onRetry={() => purchases.refetch()} />}
      </Screen>
    );
  }

  const status = purchaseStatus(purchase);
  const upi = purchase.vendor.upi;

  function pay() {
    if (!upi) return;
    void Linking.openURL(upiLink({ upiId: upi, payee: purchase!.vendor.shopName, amount: purchase!.deposit, note: `${purchase!.plan.name} membership` })).catch(() =>
      Alert.alert("No UPI app found", `Pay ${formatINR(purchase!.deposit)} to ${upi} and tap "I have paid".`),
    );
  }

  return (
    <Screen backdrop="offers">
      <StackHeader title="Membership" />
      <KeyboardAvoider>
        <ScrollView contentContainerStyle={styles.content}>
          <Card title={`${purchase.vendor.shopName} · ${purchase.plan.name}`}>
            <Text variant="h2">{purchase.bonus > 0 ? `Pay ${formatINR(purchase.deposit)}, get ${formatINR(purchase.deposit + purchase.bonus)}` : `Pay ${formatINR(purchase.deposit)}`}</Text>
            {purchase.bonus > 0 ? (
              <Text variant="small" color={colors.ink700}>
                {formatINR(purchase.bonus)} bonus, valid for {durationLabel(purchase.plan.durationDays)}. Your deposit is yours and refundable at the shop.
              </Text>
            ) : null}
          </Card>

          <Card title={status.title}>
            <Text variant="small" color={purchase.status === "CONFIRMED" ? colors.success : colors.ink700}>
              {status.body}
            </Text>
            {purchase.status === "PENDING" ? (
              <View style={styles.actions}>
                {upi ? <Button title={`Pay ${formatINR(purchase.deposit)} by UPI`} onPress={pay} /> : null}
                <Input label="UPI reference (optional)" value={reference} onChangeText={setReference} placeholder="12-digit number from your UPI app" autoCapitalize="characters" />
                <Button
                  title="I have paid"
                  variant="outline"
                  loading={claim.isPending}
                  onPress={() => claim.mutate({ id: purchase.id, reference: reference.trim() || undefined }, { onError: (error) => Alert.alert("Couldn't update", errorMessage(error)) })}
                />
                <Button
                  title="Cancel"
                  variant="ghost"
                  loading={cancel.isPending}
                  onPress={() => cancel.mutate(purchase.id, { onSuccess: goBack, onError: (error) => Alert.alert("Couldn't cancel", errorMessage(error)) })}
                />
              </View>
            ) : null}
            {purchase.status === "CLAIMED" ? (
              <Button
                title="Cancel this request"
                variant="ghost"
                loading={cancel.isPending}
                onPress={() => cancel.mutate(purchase.id, { onSuccess: goBack, onError: (error) => Alert.alert("Couldn't cancel", errorMessage(error)) })}
              />
            ) : null}
            {purchase.status === "CONFIRMED" ? <Button title="See my memberships" onPress={() => router.replace("/account/memberships")} /> : null}
          </Card>
        </ScrollView>
      </KeyboardAvoider>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.lg },
  actions: { gap: spacing.md },
});
