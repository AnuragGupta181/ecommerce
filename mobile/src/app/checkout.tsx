import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { Plus } from "lucide-react-native";
import { useState } from "react";
import { Alert, ScrollView, StyleSheet, View } from "react-native";
import { AddressLines } from "@/components/account/address-card";
import { CouponSheet } from "@/components/cart/coupon-sheet";
import { PayBar } from "@/components/cart/pay-bar";
import { PriceDetails } from "@/components/cart/price-details";
import { SavingsOptions } from "@/components/cart/savings-options";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { OptionRow } from "@/components/ui/option-row";
import { Screen } from "@/components/ui/screen";
import { StackHeader } from "@/components/ui/stack-header";
import { ErrorState, Loading } from "@/components/ui/state-view";
import { Text } from "@/components/ui/text";
import { useAddresses } from "@/hooks/use-account";
import { usePlaceOrder, useQuote, type CheckoutInput } from "@/hooks/use-cart";
import { useSettings } from "@/hooks/use-catalog";
import { errorMessage } from "@/lib/api";
import { tierBreakdown } from "@/lib/batch-pricing";
import { isShopUnavailable, priceChange } from "@/lib/cart-conflict";
import { formatINR } from "@/lib/format";
import { colors, radius, spacing } from "@/lib/theme";
import type { PaymentMethod } from "@/lib/types";

type Fulfilment = "DELIVERY" | "PICKUP";

export default function CheckoutScreen() {
  const params = useLocalSearchParams<{ coupon?: string; useCoins?: string; variantId?: string; quantity?: string; branchId?: string }>();
  const [coupon, setCoupon] = useState(params.coupon || undefined);
  const [useCoins, setUseCoins] = useState(params.useCoins === "1");
  const [couponsOpen, setCouponsOpen] = useState(false);
  const [addressId, setAddressId] = useState<string>();
  const [payment, setPayment] = useState<PaymentMethod>();
  const [note, setNote] = useState("");
  const [fulfilment, setFulfilment] = useState<Fulfilment>("DELIVERY");
  const pickup = fulfilment === "PICKUP";

  // "Buy now" checks out a single item without touching the cart.
  const items = params.variantId ? [{ variantId: params.variantId, quantity: Number(params.quantity) || 1 }] : undefined;
  const addresses = useAddresses();
  const address = addresses.data?.find((a) => a.id === addressId) ?? addresses.data?.find((a) => a.isDefault) ?? addresses.data?.[0];
  // The quote is priced for the chosen address, so the delivery fee matches what the order will charge.
  const input: CheckoutInput = { couponCode: coupon, useCoins: useCoins || undefined, items, branchId: items && params.branchId ? params.branchId : undefined, fulfilment };
  const quote = useQuote({ ...input, addressId: pickup ? undefined : address?.id });
  const settings = useSettings();
  const place = usePlaceOrder();

  const methods: { value: PaymentMethod; label: string; description: string }[] = pickup
    ? [
        { value: "PAY_AT_SHOP", label: "Pay at the shop", description: "Cash or UPI when you collect" },
        { value: "UPI_TO_SHOP", label: "Pay the shop by UPI now", description: "Pay from the order page; the shop confirms it" },
      ]
    : [
        ...(settings.data?.codEnabled !== false ? [{ value: "COD" as const, label: "Cash on delivery", description: "Pay in cash when your order arrives" }] : []),
        ...(settings.data?.upiOnDeliveryEnabled !== false ? [{ value: "UPI_ON_DELIVERY" as const, label: "UPI on delivery", description: "Scan and pay the rider at your door" }] : []),
      ];
  // A method chosen for the other fulfilment no longer applies.
  const method = payment && methods.some((m) => m.value === payment) ? payment : methods[0]?.value;

  const submit = () => {
    if ((!pickup && !address) || !method || !quote.data) return;
    const shown = quote.data.summary.payable;
    place.mutate(
      {
        ...input,
        couponCode: quote.data.summary.couponError ? undefined : coupon,
        addressId: pickup ? undefined : address?.id,
        paymentMethod: method,
        note: note.trim() || undefined,
        // The server refuses the order if its total is not the one on screen.
        expectedPayable: shown,
      },
      {
        onSuccess: (order) =>
          router.replace({ pathname: "/order-success", params: { id: order.id, orderNumber: order.orderNumber, payable: String(order.payable), coins: String(order.coinsToEarn) } }),
        onError: (error) => {
          const changed = priceChange(error);
          if (changed) {
            quote.refetch();
            const now = changed.payable !== null ? ` Your total is now ${formatINR(changed.payable)} (was ${formatINR(shown)}).` : "";
            Alert.alert("Your total changed", `Prices changed while you were checking out.${now} Check the price details and place the order again.`);
            return;
          }
          if (isShopUnavailable(error)) {
            Alert.alert("Shop can't deliver now", `${errorMessage(error)} Go back to your cart to switch to another shop.`, [{ text: "Open cart", onPress: () => router.replace("/cart") }, { text: "Close", style: "cancel" }]);
            return;
          }
          Alert.alert("Couldn't place order", errorMessage(error));
        },
      },
    );
  };

  return (
    <Screen backdrop="cart">
      <StackHeader title="Checkout" />
      {quote.isPending ? (
        <Loading layout="detail" />
      ) : quote.isError ? (
        <ErrorState error={quote.error} onRetry={() => quote.refetch()} />
      ) : (
        <>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <Card title="How do you want it?">
              <OptionRow label="Delivery" description="A delivery partner brings it to you" selected={!pickup} onPress={() => setFulfilment("DELIVERY")} />
              <OptionRow label="Pickup at the shop" description="Collect it yourself. No delivery fee" selected={pickup} onPress={() => setFulfilment("PICKUP")} />
            </Card>

            {pickup ? null : (
            <Card
              title="Deliver to"
              right={address ? <Button title="Add new" variant="ghost" small onPress={() => router.push("/account/address-form")} /> : null}
            >
              {addresses.isPending ? (
                <Loading layout="detail" />
              ) : !addresses.data?.length ? (
                <Button title="Add a delivery address" variant="outline" icon={<Plus size={18} color={colors.ink900} />} onPress={() => router.push("/account/address-form")} />
              ) : (
                addresses.data.map((a) => (
                  <OptionRow key={a.id} label={`${a.type.charAt(0)}${a.type.slice(1).toLowerCase()}${a.isDefault ? " · Default" : ""}`} selected={a.id === address?.id} onPress={() => setAddressId(a.id)} />
                ))
              )}
              {address ? <AddressLines address={address} /> : null}
            </Card>
            )}

            <Card title={`Items (${quote.data.summary.itemCount})`}>
              {quote.data.items.map((line) => (
                <View key={line.id} style={styles.line}>
                  <Image transition={200} source={line.product.imageUrl} style={styles.thumb} contentFit="contain" />
                  <View style={styles.flex}>
                    <Text numberOfLines={1}>{line.product.name}</Text>
                    <Text variant="small" color={colors.ink500}>
                      {line.variant.label ? `${line.variant.label} · ` : ""}Qty {line.quantity}
                    </Text>
                    {tierBreakdown(line.tiers) ? (
                      <Text variant="small" color={colors.ink500}>
                        {tierBreakdown(line.tiers)}
                      </Text>
                    ) : null}
                    {!line.available ? (
                      <Text variant="small" color={colors.danger}>
                        {line.unavailableReason ?? "Unavailable"}
                      </Text>
                    ) : null}
                  </View>
                  <Text variant="h3">{formatINR(line.lineTotal)}</Text>
                </View>
              ))}
            </Card>

            <SavingsOptions
              summary={quote.data.summary}
              coupon={coupon}
              useCoins={useCoins}
              onOpenCoupons={() => setCouponsOpen(true)}
              onClearCoupon={() => setCoupon(undefined)}
              onToggleCoins={setUseCoins}
            />

            <Card title="Payment">
              {methods.map((m) => (
                <OptionRow key={m.value} label={m.label} description={m.description} selected={method === m.value} onPress={() => setPayment(m.value)} />
              ))}
              {methods.length === 0 ? <Text color={colors.danger}>The store isn’t accepting orders right now.</Text> : null}
            </Card>

            <Input label="Delivery note (optional)" placeholder="E.g. ring the bell twice" value={note} onChangeText={setNote} maxLength={200} />

            <PriceDetails summary={quote.data.summary} />
          </ScrollView>
          <PayBar
            payable={quote.data.summary.payable}
            savings={quote.data.summary.totalSavings}
            label="Place order"
            loading={place.isPending}
            disabled={(!pickup && !address) || !method || quote.data.items.some((line) => !line.available)}
            onPress={submit}
          />
        </>
      )}
      <CouponSheet visible={couponsOpen} onClose={() => setCouponsOpen(false)} onApply={setCoupon} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.md },
  line: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  thumb: { width: 48, height: 48, borderRadius: radius.control, backgroundColor: colors.canvas },
  flex: { flex: 1 },
});
