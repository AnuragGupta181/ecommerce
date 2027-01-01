import { Navigation } from "lucide-react-native";
import { Alert, Linking, View } from "react-native";
import { Button } from "@/components/ui/button";
import { directionsUrl } from "@/lib/geo";
import { colors } from "@/lib/theme";

/** Opens the way to a shop in the maps app. Renders nothing while the shop's point is unknown. */
export function DirectionsButton({ point, name }: { point: Parameters<typeof directionsUrl>[0]; name: string }) {
  const url = directionsUrl(point);
  if (!url) return null;
  return (
    <View style={{ alignSelf: "flex-start" }}>
      <Button
        title="Directions"
        accessibilityLabel={`Directions to ${name}`}
        variant="outline"
        small
        icon={<Navigation size={14} color={colors.brand500} />}
        onPress={() => void Linking.openURL(url).catch(() => Alert.alert("Couldn't open maps", "No maps app or browser could open the directions."))}
      />
    </View>
  );
}
