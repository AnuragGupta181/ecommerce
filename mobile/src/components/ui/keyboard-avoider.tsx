import type { ReactNode } from "react";
import { KeyboardAvoidingView, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/**
 * Keeps the focused field above the keyboard. Use it as the direct child of `Screen`.
 *
 * The app draws edge-to-edge on Android, so the window no longer resizes for the keyboard and
 * `behavior` must be set there too. KeyboardAvoidingView measures itself relative to its parent,
 * while the keyboard position is in screen coordinates; `Screen` pads its body by the top safe-area
 * inset, so that inset is the offset between the two. Without it the last ~32dp stay hidden.
 */
export function KeyboardAvoider({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={styles.flex} behavior="padding" keyboardVerticalOffset={insets.top}>
      {children}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
});
