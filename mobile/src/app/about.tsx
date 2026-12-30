import Constants from "expo-constants";
import { Coins, Mail, Phone, Repeat, Store, Truck } from "lucide-react-native";
import type { LucideIcon } from "lucide-react-native";
import { Linking, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Logo } from "@/components/brand/logo";
import { LineArt } from "@/components/decor/line-art";
import { Card } from "@/components/ui/card";
import { Screen } from "@/components/ui/screen";
import { StackHeader } from "@/components/ui/stack-header";
import { Text } from "@/components/ui/text";
import { useSettings } from "@/hooks/use-catalog";
import { COMPANY } from "@/lib/company";
import { colors, radius, spacing } from "@/lib/theme";

const FEATURES: { icon: LucideIcon; title: string; body: string }[] = [
  { icon: Store, title: "Shops near you", body: "Groceries, medicines and daily needs from local stores, in one basket." },
  { icon: Truck, title: "Delivery or pickup", body: "The shop delivers to your door, or you pick up the order yourself." },
  { icon: Repeat, title: "Daily essentials", body: "Subscribe to milk, curd and bread and get them every morning." },
  { icon: Coins, title: "GroLo coins", body: "Earn coins on delivered orders and use them on your next one." },
];

const COMPANY_ROWS = [
  ["Company", COMPANY.legalName],
  ["Address", COMPANY.address],
  ["GSTIN", COMPANY.gstin],
  ["LLPIN", COMPANY.llpin],
] as const;

const open = (url: string) => Linking.openURL(url).catch(() => undefined);

export default function AboutScreen() {
  const settings = useSettings();
  const phone = settings.data?.supportPhone;
  const email = settings.data?.supportEmail || COMPANY.supportEmail;
  const version = Constants.expoConfig?.version;

  return (
    <Screen>
      <LineArt preset="offers" />
      <StackHeader title="About GroLo" />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <Logo variant="lockup" height={64} />
          <Text variant="h2">Your neighbourhood store</Text>
          <Text color={colors.ink700} style={styles.center}>
            GroLo brings the shops around you into one app. Browse what they stock, see clear prices and order in a minute,
            from the stores you already trust.
          </Text>
        </View>

        <Card title="What you can do">
          {FEATURES.map(({ icon: Icon, title, body }) => (
            <View key={title} style={styles.feature}>
              <View style={styles.featureIcon}>
                <Icon size={20} color={colors.brand500} />
              </View>
              <View style={styles.flex}>
                <Text variant="h3">{title}</Text>
                <Text variant="small" color={colors.ink700}>
                  {body}
                </Text>
              </View>
            </View>
          ))}
        </Card>

        <Card title="Contact us">
          {phone ? <LinkRow icon={Phone} label={phone} hint={`Call ${phone}`} onPress={() => open(`tel:${phone}`)} /> : null}
          {[email, COMPANY.email].map((address) => (
            <LinkRow key={address} icon={Mail} label={address} hint={`Email ${address}`} onPress={() => open(`mailto:${address}`)} />
          ))}
        </Card>

        <Card title="Company details">
          {COMPANY_ROWS.map(([label, value]) => (
            <View key={label}>
              <Text variant="small" color={colors.ink500}>
                {label}
              </Text>
              <Text>{value}</Text>
            </View>
          ))}
        </Card>

        {/* The only Icons8 credit in the app; their free licence asks for a visible link. */}
        <Card title="Credits">
          <View style={styles.credit}>
            <Text variant="small" color={colors.ink700}>
              Illustrations and icons by{" "}
            </Text>
            <Pressable
              accessibilityRole="link"
              accessibilityLabel="Icons8, opens icons8.com"
              hitSlop={8}
              onPress={() => open("https://icons8.com")}
              style={styles.creditLink}
            >
              <Text variant="small" color={colors.brand500} style={styles.underline}>
                Icons8
              </Text>
            </Pressable>
          </View>
        </Card>

        {version ? (
          <Text variant="small" color={colors.ink500} style={styles.version}>
            GroLo India · Version {version}
          </Text>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

function LinkRow({ icon: Icon, label, hint, onPress }: { icon: LucideIcon; label: string; hint: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={hint} onPress={onPress} style={({ pressed }) => [styles.linkRow, pressed && styles.pressed]}>
      <Icon size={18} color={colors.brand500} />
      <Text color={colors.brand500}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing.xxxl },
  hero: { alignItems: "center", gap: spacing.sm, paddingVertical: spacing.md },
  center: { textAlign: "center" },
  flex: { flex: 1 },
  feature: { flexDirection: "row", gap: spacing.md, alignItems: "flex-start" },
  featureIcon: { width: 40, height: 40, borderRadius: radius.control, backgroundColor: colors.brand50, alignItems: "center", justifyContent: "center" },
  linkRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 44 },
  pressed: { opacity: 0.7 },
  credit: { flexDirection: "row", alignItems: "center", flexWrap: "wrap" },
  creditLink: { minHeight: 44, minWidth: 44, alignItems: "center", justifyContent: "center" },
  underline: { textDecorationLine: "underline" },
  version: { textAlign: "center" },
});
