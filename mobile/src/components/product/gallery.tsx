import { Image } from "expo-image";
import { Expand } from "lucide-react-native";
import { useRef, useState } from "react";
import { FlatList, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { Text } from "@/components/ui/text";
import { colors, spacing } from "@/lib/theme";
import type { ProductDetail } from "@/lib/types";
import { PhotoViewer } from "./photo-viewer";

/** Swipeable product photos with dots; a tap opens the full-screen viewer with pinch zoom. */
export function Gallery({ images }: { images: ProductDetail["images"] }) {
  const { width } = useWindowDimensions();
  const [index, setIndex] = useState(0);
  const [viewerOpen, setViewerOpen] = useState(false);
  const list = useRef<FlatList<ProductDetail["images"][number]>>(null);
  const many = images.length > 1;

  function closeViewer() {
    setViewerOpen(false);
    // Land the inline gallery on the photo the shopper was last looking at.
    list.current?.scrollToIndex({ index, animated: false });
  }

  return (
    <View style={styles.wrap}>
      <FlatList
        ref={list}
        horizontal
        pagingEnabled
        data={images}
        keyExtractor={(item) => item.id}
        getItemLayout={(_data, i) => ({ length: width, offset: width * i, index: i })}
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(event) => setIndex(Math.round(event.nativeEvent.contentOffset.x / width))}
        renderItem={({ item, index: i }) => (
          <Pressable accessibilityRole="imagebutton" accessibilityLabel={`Open photo ${i + 1} of ${images.length} full screen`} onPress={() => setViewerOpen(true)}>
            <Image source={item.url} accessibilityLabel={item.alt ?? undefined} style={{ width, height: width * 0.9 }} contentFit="contain" transition={150} />
          </Pressable>
        )}
      />
      <View pointerEvents="none" style={styles.expand}>
        <Expand size={16} color={colors.ink700} />
      </View>
      {many ? (
        <>
          <View pointerEvents="none" style={styles.count}>
            <Text variant="small" color={colors.surface}>
              {index + 1} / {images.length}
            </Text>
          </View>
          <View style={styles.dots}>
            {images.map((image, i) => (
              <View key={image.id} style={[styles.dot, i === index && styles.active]} />
            ))}
          </View>
        </>
      ) : null}
      {images.length > 0 ? <PhotoViewer images={images} index={index} visible={viewerOpen} onClose={closeViewer} onIndex={setIndex} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: colors.imageWell, paddingBottom: spacing.md },
  dots: { flexDirection: "row", justifyContent: "center", gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.ink300 },
  active: { width: 18, backgroundColor: colors.brand500 },
  expand: { position: "absolute", right: spacing.md, top: spacing.md, width: 32, height: 32, borderRadius: 16, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  count: { position: "absolute", left: spacing.md, top: spacing.md, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 3, backgroundColor: colors.brand500 },
});
