import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { Doodle } from "@/components/decor/doodle";
import { Button } from "@/components/ui/button";
import { Screen } from "@/components/ui/screen";
import { Text } from "@/components/ui/text";
import { colors, radius, spacing } from "@/lib/theme";

/** Unmatched links (old shares, removed products): same doodle and copy as the web store's 404. */
export default function NotFoundScreen() {
  return (
    <Screen edges={["top", "bottom"]}>
      <View style={styles.center}>
        <Doodle name="notFound" width={280} />
        <View style={styles.card}>
          <Text variant="h2" style={styles.text}>
            This stall isn&apos;t here
          </Text>
          <Text color={colors.ink500} style={styles.text}>
            The page may have moved, or the item is no longer sold. The rest of the market is open.
          </Text>
          <Button title="Back to the market" onPress={() => router.replace("/")} style={styles.action} />
          <Button title="Search" variant="outline" onPress={() => router.replace("/search")} style={styles.action} />
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: "center", padding: spacing.xl, gap: spacing.sm },
  card: { alignItems: "center", gap: spacing.md, padding: spacing.xl, borderRadius: radius.sheet, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  text: { textAlign: "center" },
  action: { alignSelf: "stretch" },
});
