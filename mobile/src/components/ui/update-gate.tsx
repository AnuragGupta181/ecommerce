import Constants from "expo-constants";
import { Download } from "lucide-react-native";
import type { ReactNode } from "react";
import { Linking, Platform } from "react-native";
import { useSettings } from "@/hooks/use-catalog";
import { isOlderVersion } from "@/lib/app-version";
import { Screen } from "./screen";
import { EmptyState } from "./state-view";

/** The app is not on the App Store yet, so only Android has a page to open. */
const STORE_URL = Platform.OS === "android" ? "https://play.google.com/store/apps/details?id=com.haat.app" : null;

/**
 * Replaces the app with an update screen when the API no longer supports this version. The API's
 * address and response shapes are built into each release, so a very old one can only fail.
 * While settings load, or if they cannot be fetched, the app works as usual.
 */
export function UpdateGate({ children }: { children: ReactNode }) {
  const { data } = useSettings();
  const current = Constants.expoConfig?.version;
  // A browser always loads the newest web build.
  const outdated = Platform.OS !== "web" && !!current && !!data?.minAppVersion && isOlderVersion(current, data.minAppVersion);
  if (!outdated) return children;
  return (
    <Screen edges={["top", "bottom"]}>
      <EmptyState
        icon={Download}
        title="Please update the app"
        description="This version no longer works with the store. Update to keep shopping. Your account and orders are safe."
        actionLabel={STORE_URL ? "Update now" : undefined}
        onAction={STORE_URL ? () => void Linking.openURL(STORE_URL).catch(() => undefined) : undefined}
      />
    </Screen>
  );
}
