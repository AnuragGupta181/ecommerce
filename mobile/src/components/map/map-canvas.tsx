import { Camera, Map, Marker, type MapRef } from "@maplibre/maplibre-react-native";
import { MapPin } from "lucide-react-native";
import { useRef } from "react";
import { StyleSheet } from "react-native";
import { colors } from "@/lib/theme";
import { MAP_STYLE_URL, type MapCanvasProps } from "./map-canvas.types";

/** The phone's own map. Needs a build that includes the native library, so not Expo Go. Use it through `MapPanel`. */
export function MapCanvas({ center, zoom, marker, onReady, onFail }: MapCanvasProps) {
  const map = useRef<MapRef>(null);
  const drawn = useRef(false);
  const ready = () => {
    if (drawn.current) return;
    drawn.current = true;
    onReady(async () => {
      if (!map.current) return center;
      const [lng, lat] = await map.current.getCenter();
      return { lat, lng };
    });
  };
  // Once the map is drawn, a failed reload is no reason to take it away.
  const fail = () => {
    if (!drawn.current) onFail();
  };
  return (
    <Map ref={map} style={StyleSheet.absoluteFill} mapStyle={MAP_STYLE_URL} androidView="texture" attribution logo={false} touchRotate={false} touchPitch={false} onDidFinishLoadingMap={ready} onDidFailLoadingMap={fail}>
      <Camera initialViewState={{ center: [center.lng, center.lat], zoom }} />
      {marker ? (
        <Marker lngLat={[center.lng, center.lat]} anchor="bottom">
          <MapPin size={40} color={colors.surface} fill={colors.brand500} />
        </Marker>
      ) : null}
    </Map>
  );
}
