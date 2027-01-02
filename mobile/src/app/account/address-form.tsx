import { useLocalSearchParams } from "expo-router";
import { Check, Map as MapIcon } from "lucide-react-native";
import { useRef, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Switch, View } from "react-native";
import { SpotPicker } from "@/components/map/spot-picker";
import { KeyboardAvoider } from "@/components/ui/keyboard-avoider";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Input } from "@/components/ui/input";
import { Screen } from "@/components/ui/screen";
import { StackHeader } from "@/components/ui/stack-header";
import { Text } from "@/components/ui/text";
import { useAddresses, useSaveAddress } from "@/hooks/use-account";
import { describePoint, detectCurrentPlace, usePincodePlace, type DetectedPlace } from "@/hooks/use-location";
import { addressOutsideMessage, mergePlace, pincodeMismatchMessage, PRESET_AREAS, type PlaceParts, type Point } from "@/lib/geo";
import { goBack } from "@/lib/navigation";
import { errorMessage, fieldErrors } from "@/lib/api";
import { useAuthStore } from "@/lib/auth-store";
import { useLocationStore } from "@/lib/location-store";
import { colors, radius, spacing } from "@/lib/theme";
import type { AddressInput } from "@/lib/types";

const TYPES: AddressInput["type"][] = ["HOME", "WORK", "OTHER"];

export default function AddressFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const user = useAuthStore((state) => state.user);
  const existing = useAddresses().data?.find((address) => address.id === id);
  const save = useSaveAddress();
  // With no pin of its own, an address starts at the area the shopper picked: near, but not their door.
  const deliveryPoint = useLocationStore((state) => state.location);
  const scroll = useRef<ScrollView>(null);
  const [locating, setLocating] = useState(false);
  const [picking, setPicking] = useState(false);
  /** The pin is only the picked area's centre, so the shopper must replace or confirm it. */
  const [approximate, setApproximate] = useState(existing?.lat == null && deliveryPoint !== null);
  const [confirmed, setConfirmed] = useState(false);
  const [pinError, setPinError] = useState<string>();
  /** What GPS found where the typed city, state or pincode says something else. */
  const [replacement, setReplacement] = useState<PlaceParts | null>(null);
  const [form, setForm] = useState<AddressInput>(() => ({
    name: existing?.name ?? user?.name ?? "",
    phone: existing?.phone ?? user?.phone ?? "",
    line1: existing?.line1 ?? "",
    line2: existing?.line2 ?? "",
    landmark: existing?.landmark ?? "",
    city: existing?.city ?? "",
    state: existing?.state ?? "",
    pincode: existing?.pincode ?? "",
    type: existing?.type ?? "HOME",
    isDefault: existing?.isDefault ?? false,
    lat: existing?.lat ?? deliveryPoint?.lat ?? null,
    lng: existing?.lng ?? deliveryPoint?.lng ?? null,
  }));

  /** The pin decides distance and delivery fee, so it matters more than the typed text. */
  const placePin = (place: DetectedPlace) => {
    setReplacement(mergePlace(form, place).replacement);
    setForm((current) => ({
      ...current,
      ...mergePlace(current, place).filled,
      lat: place.lat,
      lng: place.lng,
      line1: current.line1 || place.street || "",
      line2: current.line2 || place.area || "",
    }));
    setApproximate(false);
    setPinError(undefined);
  };
  const useCurrentLocation = async () => {
    setLocating(true);
    try {
      placePin(await detectCurrentPlace());
    } catch (error) {
      Alert.alert("Couldn't get your location", errorMessage(error));
    } finally {
      setLocating(false);
    }
  };
  const confirmSpot = async (point: Point) => {
    setPicking(false);
    setReplacement(null);
    // The pin moves at once; its name follows when the lookup answers.
    setForm((current) => ({ ...current, ...point }));
    setApproximate(false);
    setPinError(undefined);
    placePin(await describePoint(point));
  };
  const errors = fieldErrors(save.error);
  const set = <K extends keyof AddressInput>(key: K) => (value: AddressInput[K]) => setForm((current) => ({ ...current, [key]: value }));

  const pin = form.lat != null && form.lng != null ? { lat: form.lat, lng: form.lng } : null;
  const pincodePlace = usePincodePlace(form.pincode.trim()).data;
  const mapStart = pin ?? pincodePlace ?? PRESET_AREAS[0];
  const warnings = [addressOutsideMessage(pin ?? pincodePlace ?? null), pincodeMismatchMessage(pin, form.pincode.trim(), pincodePlace)].filter((message) => message !== null);

  const submit = () => {
    if (approximate && !confirmed) {
      setPinError("Use your current location, choose the spot on the map, or confirm the approximate pin.");
      scroll.current?.scrollTo({ y: 0, animated: true });
      return;
    }
    const input = { ...form, line2: form.line2?.trim() || null, landmark: form.landmark?.trim() || null };
    save.mutate(
      { id, input },
      { onSuccess: goBack, onError: (error) => Object.keys(fieldErrors(error)).length || Alert.alert("Couldn't save address", errorMessage(error)) },
    );
  };

  return (
    <Screen backdrop="account">
      <StackHeader title={id ? "Edit address" : "Add address"} />
      <KeyboardAvoider>
        <ScrollView ref={scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Button title={form.lat != null ? "Update pin to my current location" : "Use my current location"} variant="outline" loading={locating} onPress={useCurrentLocation} />
          <Button title="Choose on map" variant="outline" icon={<MapIcon size={18} color={colors.brand500} />} onPress={() => setPicking(true)} />
          <Text variant="small" color={colors.ink500}>
            {!pin
              ? "No delivery pin yet. Shops use it to work out distance and delivery charge."
              : approximate
                ? `Approximate pin: ${deliveryPoint?.label ?? "your area"}. This is the area you picked, not your door. Distance and delivery charge are worked out from it.`
                : `Delivery pin: ${pin.lat.toFixed(4)}, ${pin.lng.toFixed(4)}`}
          </Text>
          {approximate ? (
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: confirmed }}
              onPress={() => {
                setConfirmed(!confirmed);
                setPinError(undefined);
              }}
              style={styles.confirm}
            >
              <View style={[styles.box, confirmed && styles.boxOn]}>{confirmed ? <Check size={16} color={colors.onBrand} /> : null}</View>
              <Text variant="h3" style={styles.flex}>
                Use this approximate pin
              </Text>
            </Pressable>
          ) : null}
          {pinError ? (
            <Text variant="small" color={colors.danger} accessibilityRole="alert">
              {pinError}
            </Text>
          ) : null}
          {replacement ? (
            <View style={styles.note}>
              <Text variant="small">{`The pin is in ${[replacement.city, replacement.state, replacement.pincode].filter(Boolean).join(", ")}.`}</Text>
              <Button
                title="Use this in the address"
                variant="outline"
                onPress={() => {
                  setForm((current) => ({ ...current, ...replacement }));
                  setReplacement(null);
                }}
              />
            </View>
          ) : null}
          {warnings.map((message) => (
            <View key={message} style={styles.note}>
              <Text variant="small" color={colors.warning}>
                {message}
              </Text>
            </View>
          ))}
          <Input label="Full name" value={form.name} onChangeText={set("name")} error={errors.name} />
          <Input label="Phone" value={form.phone} onChangeText={set("phone")} keyboardType="phone-pad" error={errors.phone} />
          <Input label="House no., building, street" value={form.line1} onChangeText={set("line1")} error={errors.line1} />
          <Input label="Area, colony (optional)" value={form.line2 ?? ""} onChangeText={set("line2")} error={errors.line2} />
          <Input label="Landmark (optional)" value={form.landmark ?? ""} onChangeText={set("landmark")} error={errors.landmark} />
          <View style={styles.row}>
            <View style={styles.flex}>
              <Input label="City" value={form.city} onChangeText={set("city")} error={errors.city} />
            </View>
            <View style={styles.flex}>
              <Input label="Pincode" value={form.pincode} onChangeText={set("pincode")} keyboardType="number-pad" maxLength={6} error={errors.pincode} />
            </View>
          </View>
          <Input label="State" value={form.state} onChangeText={set("state")} error={errors.state} />
          <Text variant="small" color={colors.ink700}>
            Address type
          </Text>
          <View style={styles.chips}>
            {TYPES.map((type) => (
              <Chip key={type} label={type.charAt(0) + type.slice(1).toLowerCase()} selected={form.type === type} onPress={() => set("type")(type)} />
            ))}
          </View>
          <View style={styles.switchRow}>
            <Text variant="h3">Make this my default address</Text>
            <Switch value={form.isDefault} onValueChange={set("isDefault")} trackColor={{ true: colors.brand500, false: colors.line }} thumbColor={colors.surface} />
          </View>
          <Button title="Save address" loading={save.isPending} onPress={submit} />
        </ScrollView>
      </KeyboardAvoider>
      {picking ? <SpotPicker start={{ lat: mapStart.lat, lng: mapStart.lng }} rough={approximate || !pin} onConfirm={confirmSpot} onClose={() => setPicking(false)} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: spacing.lg, gap: spacing.md },
  row: { flexDirection: "row", gap: spacing.md },
  chips: { flexDirection: "row", gap: spacing.sm },
  confirm: { flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 48, padding: spacing.md, borderRadius: radius.control, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: colors.ink500, alignItems: "center", justifyContent: "center" },
  boxOn: { borderColor: colors.brand500, backgroundColor: colors.brand500 },
  note: { gap: spacing.sm, padding: spacing.md, borderRadius: radius.control, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  switchRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: spacing.sm },
});
