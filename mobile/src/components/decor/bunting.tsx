import { useState } from "react";
import { View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Polygon } from "react-native-svg";

/**
 * A string of triangular flags hanging from a thin line, like the market-stall bunting on web.
 * Decoration only: no touches, hidden from screen readers.
 *
 * Usage: the parent positions it, usually pinned to the top of a header.
 *   <Bunting style={{ position: "absolute", top: 0, left: 0, right: 0 }} />
 * It fills the width of its parent and fits as many flags as the width allows.
 * The flags hang still (owner decision, 2027-01-01).
 */

const FLAG_COLORS = ["#0B3D6B", "#D69A5E", "#5B8DC4", "#9CC0E6"] as const;
const FLAG_W = 18;
const FLAG_H = 18;
const GAP = 3;
const LINE_COLOR = "#0B3D6B";

function Flag({ color }: { color: string }) {
  return (
    <Svg width={FLAG_W} height={FLAG_H} viewBox="0 0 18 18" style={{ marginHorizontal: GAP / 2 }}>
      <Polygon points="0,0 18,0 9,18" fill={color} />
    </Svg>
  );
}

export function Bunting({ style }: { style?: StyleProp<ViewStyle> }) {
  const [width, setWidth] = useState(0);

  const onLayout = (e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width));
  const count = Math.max(0, Math.floor(width / (FLAG_W + GAP)));

  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={onLayout}
      style={[{ alignSelf: "stretch", overflow: "hidden" }, style]}
    >
      <View style={{ height: 1, backgroundColor: LINE_COLOR, opacity: 0.5 }} />
      <View style={{ flexDirection: "row", justifyContent: "center" }}>
        {Array.from({ length: count }, (_, i) => (
          <Flag key={i} color={FLAG_COLORS[i % FLAG_COLORS.length]} />
        ))}
      </View>
    </View>
  );
}
