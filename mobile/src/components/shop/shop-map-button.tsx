import { Map as MapIcon } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";
import { MapModal } from "@/components/map/map-modal";
import { MapPanel } from "@/components/map/map-panel";
import { Button } from "@/components/ui/button";
import { directionsUrl, type Point } from "@/lib/geo";
import { colors } from "@/lib/theme";
import { DirectionsButton } from "./directions-button";

const STREET_ZOOM = 15;

/** Opens a shop on a map. Renders nothing while the shop's point is unknown. */
export function ShopMapButton({ point, name }: { point: { lat?: number | null; lng?: number | null }; name: string }) {
  const [open, setOpen] = useState(false);
  if (!directionsUrl(point)) return null;
  const center: Point = { lat: point.lat!, lng: point.lng! };
  return (
    <View>
      <Button title="Show map" accessibilityLabel={`Show map of ${name}`} variant="outline" small icon={<MapIcon size={14} color={colors.brand500} />} onPress={() => setOpen(true)} />
      {open ? (
        <MapModal title={name} onClose={() => setOpen(false)} footer={<DirectionsButton point={point} name={name} />}>
          <MapPanel center={center} zoom={STREET_ZOOM} marker failedText="The map could not load. Use the address or Directions instead." />
        </MapModal>
      ) : null}
    </View>
  );
}
