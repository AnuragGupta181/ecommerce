import { ScrollView, StyleSheet, View } from "react-native";
import { LineArt } from "@/components/decor/line-art";
import { Card } from "@/components/ui/card";
import { Screen } from "@/components/ui/screen";
import { StackHeader } from "@/components/ui/stack-header";
import { Text } from "@/components/ui/text";
import { colors, spacing } from "@/lib/theme";

// Same copy as the web store's page (web/app/returns/page.tsx). Rules: docs/adr/0016-return-policy-by-category.md.
const SECTIONS: { title: string; lines: string[] }[] = [
  {
    title: "What you can return",
    lines: [
      "An item that arrived damaged, expired or wrong can always be returned in time, whatever its rule says.",
      "Changing your mind depends on the item. Each product page and the checkout show its rule: no returns, exchange only, or exchange or money back.",
      "The rule shown when you ordered is the one that counts for that order.",
    ],
  },
  {
    title: "How much time you have",
    lines: ["The product page shows the time. It starts when you get the order: usually 24 hours for food and 2 days for everything else.", "After you ask, you have 2 days to bring the item to the shop. If you do not come, the return closes by itself."],
  },
  {
    title: "How to return",
    lines: [
      "Open the order, choose Return items, pick what is wrong and add a photo of a damaged or wrong item.",
      "Bring the item to the shop that sold it and show the 6-digit code from your order. Nobody collects returns from your home.",
      "Bring it unused, with its tags and packing, unless it came damaged.",
    ],
  },
  {
    title: "A new item or your money back",
    lines: [
      "The shop checks the item in front of you. Then it gives you a new one, or your money back in cash or by UPI, right there.",
      "You get back what you paid for the item, after your coupon and coins. Coins and membership money go back to where they came from.",
      "The delivery fee is given back only when you return the whole order.",
    ],
  },
  {
    title: "If the shop refuses",
    lines: ["The shop can refuse if the item is fine, used, or not what it sold. You keep the item and no money is paid. This decision is final, and the same item cannot be returned again."],
  },
];

export default function ReturnsScreen() {
  return (
    <Screen>
      <LineArt preset="offers" />
      <StackHeader title="Returns and refunds" />
      <ScrollView contentContainerStyle={styles.content}>
        {SECTIONS.map(({ title, lines }) => (
          <Card key={title} title={title}>
            {lines.map((line) => (
              <View key={line} style={styles.line}>
                <Text color={colors.ink700}>{"\u2022"}</Text>
                <Text color={colors.ink700} style={styles.flex}>
                  {line}
                </Text>
              </View>
            ))}
          </Card>
        ))}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing.xxxl },
  line: { flexDirection: "row", gap: spacing.sm },
  flex: { flex: 1 },
});
