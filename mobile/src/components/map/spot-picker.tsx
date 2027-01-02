import { MapPin } from "lucide-react-native";
import { useState } from "react";
import { Alert, StyleSheet, View } from "react-native";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import type { Point } from "@/lib/geo";
import { colors } from "@/lib/theme";
import { MapModal } from "./map-modal";
import { MapPanel } from "./map-panel";

/** Close enough to tell one door from the next, or the whole town when only the area is known. */
const DOOR_ZOOM = 17;
const TOWN_ZOOM = 13;
const PIN = 44;

type SpotPickerProps = {
  start: Point;
  /** True when `start` is only an area, so the map opens wider. */
  rough?: boolean;
  onConfirm: (point: Point) => void;
  onClose: () => void;
};

/** Choose a spot by moving the map under a fixed pin. */
export function SpotPicker({ start, rough, onConfirm, onClose }: SpotPickerProps) {
  const [getCenter, setGetCenter] = useState<(() => Promise<Point>) | null>(null);
  const [reading, setReading] = useState(false);
  const confirm = async () => {
    if (!getCenter) return;
    setReading(true);
    try {
      const { lat, lng } = await getCenter();
      onConfirm({ lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) });
    } catch {
      setReading(false);
      Alert.alert("Couldn't read the map", "Try again, or use your current location.");
    }
  };
  return (
    <MapModal
      title="Choose the spot"
      onClose={onClose}
      footer={
        <>
          <Text color={colors.ink700}>Move the map until the pin is on your door.</Text>
          <Button title="Confirm this spot" disabled={!getCenter} loading={reading} onPress={confirm} />
        </>
      }
    >
      <MapPanel center={start} zoom={rough ? TOWN_ZOOM : DOOR_ZOOM} onReady={(read) => setGetCenter(() => read)} failedText="The map could not load. Close it, then use your current location or type the address.">
        <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none">
          <MapPin size={PIN} color={colors.surface} fill={colors.brand500} style={styles.pin} />
        </View>
      </MapPanel>
    </MapModal>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: "center", justifyContent: "center" },
  // The tip of the icon (22 of its 24 units down), not its middle, marks the centre of the map.
  pin: { marginBottom: PIN * (20 / 24) },
});
