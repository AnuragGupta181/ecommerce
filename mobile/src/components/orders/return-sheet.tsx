import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { Camera, Images } from "lucide-react-native";
import { useState } from "react";
import { Alert, StyleSheet, View } from "react-native";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { OptionRow } from "@/components/ui/option-row";
import { QuantityStepper } from "@/components/ui/quantity-stepper";
import { Sheet } from "@/components/ui/sheet";
import { Text } from "@/components/ui/text";
import { useRequestReturn } from "@/hooks/use-orders";
import { errorMessage } from "@/lib/api";
import { needsPhoto, RETURN_REASONS, WISH_LABEL, wishesFor, type ReturnReason, type ReturnWish } from "@/lib/returns";
import { colors, radius, spacing } from "@/lib/theme";
import type { OrderDetail } from "@/lib/types";

/** What comes back, why, and what the customer wants for it. The server checks every rule again. */
export function ReturnSheet({ order, onClose }: { order: OrderDetail; onClose: () => void }) {
  const items = order.items.filter((item) => item.returns?.canReturn);
  const [quantities, setQuantities] = useState<Record<string, number>>(items.length === 1 ? { [items[0].id]: 1 } : {});
  const [reason, setReason] = useState<ReturnReason>();
  const [wish, setWish] = useState<ReturnWish>();
  const [photo, setPhoto] = useState<string>();
  const [note, setNote] = useState("");
  const request = useRequestReturn();

  const chosen = items.filter((item) => quantities[item.id]);
  const policies = chosen.map((item) => item.returns!.policy);
  const wishes = reason ? wishesFor(policies, reason) : [];
  const finalWish = wishes.length === 1 ? wishes[0] : wish && wishes.includes(wish) ? wish : undefined;
  const ready = chosen.length > 0 && !!reason && !!finalWish && (!needsPhoto(reason) || !!photo);

  /** `quality` re-encodes the photo, so it stays under the server's upload limit. */
  async function pick(from: "camera" | "library") {
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 0.4 };
    if (from === "camera" && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
      return Alert.alert("Camera is off", "Allow the camera in your phone's settings, or choose a photo from the gallery.");
    }
    const result = from === "camera" ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    if (!result.canceled) setPhoto(result.assets[0].uri);
  }

  function submit() {
    if (!reason || !finalWish) return;
    request.mutate(
      { id: order.id, photo, items: chosen.map((item) => ({ orderItemId: item.id, quantity: quantities[item.id] })), reason, wish: finalWish, note: note.trim() || undefined },
      { onSuccess: onClose, onError: (error) => Alert.alert("Couldn't request the return", errorMessage(error)) },
    );
  }

  return (
    <Sheet visible title="Return items" onClose={onClose} footer={<Button title="Request return" loading={request.isPending} disabled={!ready} onPress={submit} />}>
      <Text color={colors.ink700}>You bring them to {order.vendor?.shopName ?? "the shop"} within 2 days, and the shop checks them there. Its decision is final.</Text>

      <Text variant="h3">Which items?</Text>
      {items.map((item) => (
        <OptionRow
          key={item.id}
          multiple
          label={item.productName}
          selected={!!quantities[item.id]}
          onPress={() => setQuantities({ ...quantities, [item.id]: quantities[item.id] ? 0 : 1 })}
          right={quantities[item.id] && item.returns!.quantityLeft > 1 ? <QuantityStepper value={quantities[item.id]} max={item.returns!.quantityLeft} onChange={(quantity) => setQuantities({ ...quantities, [item.id]: quantity })} /> : undefined}
        />
      ))}

      <Text variant="h3">What is wrong?</Text>
      {RETURN_REASONS.filter(({ value }) => wishesFor(policies, value).length > 0).map(({ value, label }) => (
        <OptionRow key={value} label={label} selected={reason === value} onPress={() => setReason(value)} />
      ))}

      {wishes.length > 0 ? (
        <>
          <Text variant="h3">What would you like?</Text>
          {wishes.map((value) => (
            <OptionRow key={value} label={WISH_LABEL[value]} selected={finalWish === value} onPress={() => setWish(value)} />
          ))}
        </>
      ) : null}

      {reason && reason !== "CHANGED_MIND" ? (
        <>
          <Text variant="h3">Photo of the item{needsPhoto(reason) ? "" : " (optional)"}</Text>
          {reason === "EXPIRED" ? (
            <Text variant="small" color={colors.ink500}>
              Show the printed date if you have one.
            </Text>
          ) : null}
          {photo ? <Image source={photo} style={styles.photo} contentFit="cover" accessibilityLabel="Your photo of the item" /> : null}
          <View style={styles.row}>
            <Button title="Camera" icon={<Camera size={16} color={colors.ink900} />} variant="outline" small onPress={() => void pick("camera")} />
            <Button title="Gallery" icon={<Images size={16} color={colors.ink900} />} variant="outline" small onPress={() => void pick("library")} />
          </View>
        </>
      ) : null}

      <Input label="Anything else? (optional)" value={note} onChangeText={setNote} maxLength={500} multiline />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: spacing.sm },
  photo: { width: 96, height: 96, borderRadius: radius.control, backgroundColor: colors.canvas },
});
