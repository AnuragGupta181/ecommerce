import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { Doodle, type DoodleName } from "@/components/decor/doodle";
import { Button } from "@/components/ui/button";
import { Screen } from "@/components/ui/screen";
import { Text } from "@/components/ui/text";
import { deviceStore } from "@/lib/device-store";
import { colors, spacing } from "@/lib/theme";

const SLIDES: { doodle: DoodleName; title: string; body: string }[] = [
  { doodle: "onboardingStore", title: "Your local store, in your pocket", body: "Browse everything on the shelves with honest prices and real stock." },
  { doodle: "onboardingDelivery", title: "Delivered by people you know", body: "Track your order and call your delivery partner directly." },
  { doodle: "onboardingCoins", title: "Earn coins on every order", body: "Get coins when your order is delivered and use them on the next one." },
];

export default function OnboardingScreen() {
  const [index, setIndex] = useState(0);
  const slide = SLIDES[index];
  const last = index === SLIDES.length - 1;

  const finish = async () => {
    await deviceStore.setOnboarded();
    router.replace("/");
  };

  return (
    <Screen edges={["top", "bottom"]}>
      <Pressable accessibilityRole="button" hitSlop={12} onPress={finish} style={styles.skip}>
        <Text color={colors.ink500}>Skip</Text>
      </Pressable>
      {/* keyed by slide so each one fades in fresh */}
      <Animated.View key={slide.doodle} entering={FadeIn.duration(260)} style={styles.center}>
        <Doodle name={slide.doodle} width={320} />
        <Text variant="display" style={styles.text}>
          {slide.title}
        </Text>
        <Text color={colors.ink700} style={styles.text}>
          {slide.body}
        </Text>
      </Animated.View>
      <View style={styles.footer}>
        <View style={styles.dots}>
          {SLIDES.map((s, i) => (
            <View key={s.title} style={[styles.dot, i === index && styles.dotActive]} />
          ))}
        </View>
        <Button title={last ? "Start shopping" : "Next"} onPress={() => (last ? finish() : setIndex(index + 1))} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  skip: { alignSelf: "flex-end", padding: spacing.lg },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.lg, padding: spacing.xxl },
  text: { textAlign: "center" },
  footer: { padding: spacing.lg, gap: spacing.xl },
  dots: { flexDirection: "row", justifyContent: "center", gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.ink300 },
  dotActive: { width: 18, backgroundColor: colors.ink900 },
});
