import { Image } from "expo-image";
import { router } from "expo-router";
import { X } from "lucide-react-native";
import type { ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Logo } from "@/components/brand/logo";
import { Doodle, type DoodleName } from "@/components/decor/doodle";
import { LineArt } from "@/components/decor/line-art";
import { KeyboardAvoider } from "@/components/ui/keyboard-avoider";
import { Screen } from "@/components/ui/screen";
import { Text } from "@/components/ui/text";
import { useLoginPrompt } from "@/lib/login-prompt";
import { colors, fonts, radius, spacing } from "@/lib/theme";

/** Everyday groceries peeking into the header, bundled so sign-in never waits on a CDN. */
const HERO_ITEMS = [
  { key: "milk", source: require("../../../assets/backdrop/milk.webp"), style: { right: 118, top: 10, transform: [{ rotate: "-8deg" }] } },
  { key: "eggs", source: require("../../../assets/backdrop/eggs.webp"), style: { right: -6, top: -8 } },
  { key: "strawberry", source: require("../../../assets/backdrop/strawberry.webp"), style: { right: 60, bottom: -24 } },
  { key: "lemon", source: require("../../../assets/backdrop/lemon.webp"), style: { right: -24, bottom: -30, transform: [{ rotate: "12deg" }] } },
];

/** `doodle` adds a hand-drawn doodle under the header, as the web store does on phones. */
export function AuthLayout({ title, subtitle, doodle, children }: { title: string; subtitle: string; doodle?: DoodleName; children: ReactNode }) {
  const close = () => {
    // Abandoning auth drops the guest's pending action.
    useLoginPrompt.getState().dismiss();
    if (router.canGoBack()) router.back();
    else router.replace("/");
  };

  return (
    <Screen edges={["top", "bottom"]}>
      <LineArt preset="auth" />
      <KeyboardAvoider>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={12} onPress={close} style={styles.close}>
            <X size={24} color={colors.ink900} />
          </Pressable>
          <View style={styles.hero}>
            {HERO_ITEMS.map((item) => (
              <Image key={item.key} source={item.source} contentFit="contain" style={[styles.produce, item.style]} accessible={false} />
            ))}
            <View style={styles.brand} accessible accessibilityRole="image" accessibilityLabel="GroLo India">
              <View style={styles.mark}>
                <Logo variant="mark" height={32} color={colors.surface} label="" />
              </View>
              <View>
                <Text variant="h1" color={colors.brand500}>
                  GroLo
                </Text>
                <Text variant="small" color={colors.tanText} style={styles.india}>
                  INDIA
                </Text>
              </View>
            </View>
          </View>
          {doodle ? <Doodle name={doodle} width={224} /> : null}
          <View style={styles.heading}>
            <Text variant="display">{title}</Text>
            <Text color={colors.ink500}>{subtitle}</Text>
          </View>
          {children}
        </ScrollView>
      </KeyboardAvoider>
    </Screen>
  );
}

/** After a successful sign-in: leave the auth stack, then run whatever the guest was trying to do. */
export function finishAuth() {
  if (router.canGoBack()) router.back();
  else router.replace("/");
  useLoginPrompt.getState().resume();
}

const styles = StyleSheet.create({
  content: { padding: spacing.xl, gap: spacing.lg },
  close: { alignSelf: "flex-end", width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  hero: { height: 170, borderRadius: radius.sheet, backgroundColor: colors.brand100, overflow: "hidden", justifyContent: "flex-end", padding: spacing.lg },
  produce: { position: "absolute", width: 110, height: 110 },
  brand: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  india: { fontFamily: fonts.bodyBold, letterSpacing: 2, marginTop: -2 },
  mark: { width: 52, height: 52, borderRadius: 16, backgroundColor: colors.brand500, alignItems: "center", justifyContent: "center" },
  heading: { gap: spacing.xs },
});
