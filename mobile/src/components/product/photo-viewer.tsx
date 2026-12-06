import { X } from "lucide-react-native";
import { useState } from "react";
import { FlatList, Modal, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "@/components/ui/text";
import { colors, spacing } from "@/lib/theme";
import type { ProductDetail } from "@/lib/types";
import { ZoomableImage } from "./zoomable-image";

/** Full-screen photos: swipe between them, pinch or double-tap to zoom. */
export function PhotoViewer({ images, index, visible, onClose, onIndex }: { images: ProductDetail["images"]; index: number; visible: boolean; onClose: () => void; onIndex: (index: number) => void }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [zoomed, setZoomed] = useState(false);
  const photoHeight = height - insets.top - insets.bottom - 64;

  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      {/* A Modal is its own native root on Android, so gestures need their own root view. */}
      <GestureHandlerRootView style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <View style={styles.header}>
          <Text variant="body" color={colors.ink700}>
            {index + 1} / {images.length}
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Close photos" hitSlop={12} onPress={onClose} style={styles.close}>
            <X size={24} color={colors.ink900} />
          </Pressable>
        </View>
        <FlatList
          horizontal
          pagingEnabled
          data={images}
          initialScrollIndex={index}
          getItemLayout={(_data, i) => ({ length: width, offset: width * i, index: i })}
          scrollEnabled={!zoomed}
          keyExtractor={(item) => item.id}
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={(event) => onIndex(Math.round(event.nativeEvent.contentOffset.x / width))}
          renderItem={({ item }) => <ZoomableImage uri={item.url} label={item.alt ?? undefined} width={width} height={photoHeight} onZoomChange={setZoomed} />}
        />
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  header: { height: 56, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: spacing.md },
  close: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
});
