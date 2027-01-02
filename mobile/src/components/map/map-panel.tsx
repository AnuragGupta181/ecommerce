import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { Text } from "@/components/ui/text";
import { colors, spacing } from "@/lib/theme";
import { loadMapCanvas } from "./load-map-canvas";
import type { MapCanvasProps } from "./map-canvas.types";

/** Loaded on first use, which keeps the map out of the start-up code. */
const MapCanvas = lazy(loadMapCanvas);

/** A map that never answers, for example with no internet, counts as failed after this long. */
const LOAD_TIMEOUT_MS = 20_000;

class CatchMissingMap extends Component<{ onError: () => void; children: ReactNode }, { broken: boolean }> {
  override state = { broken: false };
  static getDerivedStateFromError() {
    return { broken: true };
  }
  override componentDidCatch() {
    this.props.onError();
  }
  override render() {
    return this.state.broken ? null : this.props.children;
  }
}

type MapPanelProps = Omit<MapCanvasProps, "onReady" | "onFail"> & {
  /** What to do instead, shown when there is no map. */
  failedText: string;
  onReady?: MapCanvasProps["onReady"];
  /** Drawn over the map once it is there. */
  children?: ReactNode;
};

/** A map with its loading and failed states. Fills its parent. */
export function MapPanel({ failedText, onReady, children, ...map }: MapPanelProps) {
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const fail = () => setState((current) => (current === "ready" ? current : "failed"));

  useEffect(() => {
    const timer = setTimeout(() => setState((current) => (current === "loading" ? "failed" : current)), LOAD_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, []);

  if (state === "failed") {
    return (
      <View style={styles.center}>
        <Text accessibilityRole="alert" style={styles.failed}>
          {failedText}
        </Text>
      </View>
    );
  }
  return (
    <View style={styles.fill}>
      <CatchMissingMap onError={fail}>
        <Suspense fallback={null}>
          <MapCanvas
            {...map}
            onFail={fail}
            onReady={(getCenter) => {
              setState("ready");
              onReady?.(getCenter);
            }}
          />
        </Suspense>
      </CatchMissingMap>
      {state === "loading" ? (
        <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none">
          <ActivityIndicator color={colors.brand500} accessibilityLabel="Loading map" />
        </View>
      ) : (
        children
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, overflow: "hidden", backgroundColor: colors.brand100 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xl },
  failed: { textAlign: "center" },
});
