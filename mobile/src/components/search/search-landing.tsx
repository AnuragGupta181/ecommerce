import { Clock, TrendingUp, X } from "lucide-react-native";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { ProductRail } from "@/components/product/product-rail";
import { Chip } from "@/components/ui/chip";
import { Text } from "@/components/ui/text";
import { openListing } from "@/lib/navigation";
import { colors, radius, spacing } from "@/lib/theme";
import type { SearchLanding as Landing } from "@/lib/types";

type Props = {
  recent: string[];
  landing: Landing | undefined;
  onSearch: (term: string) => void;
  onRemoveRecent: (term: string) => void;
  onClearRecent: () => void;
};

/** The search screen before anything is typed: the shopper's own history first, then discovery. */
export function SearchLanding({ recent, landing, onSearch, onRemoveRecent, onClearRecent }: Props) {
  return (
    <View style={styles.stack}>
      {recent.length ? (
        <Section title="Recent searches" action={{ label: "Clear all", onPress: onClearRecent }}>
          <View style={styles.chips}>
            {recent.map((term) => (
              <View key={term} style={styles.recent}>
                <Pressable accessibilityRole="button" style={styles.recentLabel} onPress={() => onSearch(term)}>
                  <Clock size={14} color={colors.ink500} />
                  <Text variant="small" color={colors.ink900} numberOfLines={1}>
                    {term}
                  </Text>
                </Pressable>
                <Pressable accessibilityLabel={`Remove ${term}`} hitSlop={8} onPress={() => onRemoveRecent(term)}>
                  <X size={14} color={colors.ink500} />
                </Pressable>
              </View>
            ))}
          </View>
        </Section>
      ) : null}
      {landing ? (
        <>
          <ProductRail title="Recently viewed" products={landing.recentlyViewed} />
          {landing.trending.length ? (
            <Section title="Trending" icon={<TrendingUp size={18} color={colors.ink500} />}>
              <View style={styles.chips}>
                {landing.trending.map((term) => (
                  <Chip key={term} label={term} onPress={() => onSearch(term)} />
                ))}
              </View>
            </Section>
          ) : null}
          {landing.popularCategories.length ? (
            <Section title="Popular categories">
              <View style={styles.chips}>
                {landing.popularCategories.map((category) => (
                  <Chip key={category.id} label={category.name} onPress={() => openListing({ category: category.slug }, category.name)} />
                ))}
              </View>
            </Section>
          ) : null}
          <ProductRail title="Buy again" products={landing.buyAgain} />
          <ProductRail title="New arrivals" products={landing.newArrivals} onSeeAll={() => openListing({ sort: "newest" }, "New arrivals")} />
        </>
      ) : null}
    </View>
  );
}

function Section({ title, icon, action, children }: { title: string; icon?: ReactNode; action?: { label: string; onPress: () => void }; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Text variant="h3">{title}</Text>
        {action ? (
          <Pressable hitSlop={8} onPress={action.onPress}>
            <Text variant="small" color={colors.brand700}>
              {action.label}
            </Text>
          </Pressable>
        ) : (
          icon
        )}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.xl, paddingVertical: spacing.lg },
  section: { gap: spacing.sm, paddingHorizontal: spacing.lg },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  recent: { flexDirection: "row", alignItems: "center", gap: spacing.sm, height: 34, paddingHorizontal: 12, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, maxWidth: "100%" },
  recentLabel: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1 },
});
