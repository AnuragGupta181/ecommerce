import { Image } from "expo-image";
import { StyleSheet, View } from "react-native";
import { colors, fonts } from "@/lib/theme";
import { Text } from "./text";

/** Yellow star from Icons8 (docs/CREDITS.md); the chip is decorative, the number carries the meaning. */
const STAR = require("../../../assets/icons/star-icons8.png");

export function RatingChip({ rating, count }: { rating: number; count?: number }) {
  if (!rating) return null;
  return (
    <View style={styles.row}>
      <View style={[styles.chip, { backgroundColor: rating >= 3 ? colors.success : colors.danger }]}>
        <Text variant="small" color={colors.surface} style={styles.bold}>
          {rating.toFixed(1)}
        </Text>
        <Image source={STAR} contentFit="contain" style={styles.star} accessible={false} />
      </View>
      {count !== undefined ? (
        <Text variant="small" color={colors.ink500}>
          ({count})
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 4 },
  chip: { flexDirection: "row", alignItems: "center", gap: 2, paddingHorizontal: 5, paddingVertical: 1, borderRadius: 4 },
  star: { width: 11, height: 11 },
  bold: { fontFamily: fonts.bodyBold },
});
