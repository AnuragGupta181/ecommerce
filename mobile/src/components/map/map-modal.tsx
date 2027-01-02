import { X } from "lucide-react-native";
import type { ReactNode } from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "@/components/ui/text";
import { colors, spacing } from "@/lib/theme";

/** Full screen, because a map inside a scrolling page fights the page for every drag. */
export function MapModal({ title, onClose, footer, children }: { title: string; onClose: () => void; footer: ReactNode; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <View style={styles.header}>
          <Text variant="h2" numberOfLines={1} style={styles.title}>
            {title}
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Close map" onPress={onClose} style={styles.close}>
            <X size={24} color={colors.ink900} />
          </Pressable>
        </View>
        <View style={styles.map}>{children}</View>
        <View style={styles.footer}>{footer}</View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  header: { height: 56, flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingLeft: spacing.lg, paddingRight: spacing.xs },
  title: { flex: 1 },
  close: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  map: { flex: 1 },
  footer: { gap: spacing.md, padding: spacing.lg, borderTopWidth: 1, borderTopColor: colors.line },
});
