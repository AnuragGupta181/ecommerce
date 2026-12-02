import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { LocationSheet } from "@/components/location/location-sheet";
import { useDeliveryLocation } from "@/hooks/use-location";
import { Bell } from "lucide-react-native";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { Logo } from "@/components/brand/logo";
import { Bunting } from "@/components/decor/bunting";
import { HeaderRider } from "@/components/decor/header-rider";
import { LineArt } from "@/components/decor/line-art";
import { BannerCarousel } from "@/components/home/banner-carousel";
import { CategoryStrip } from "@/components/home/category-strip";
import { DailyEssentials } from "@/components/home/daily-essentials";
import { NearbyShops } from "@/components/home/nearby-shops";
import { LocationBar } from "@/components/location/location-bar";
import { BASKET_CLEARANCE } from "@/components/navigation/pill-tab-bar";
import { ProductRail } from "@/components/product/product-rail";
import { Screen } from "@/components/ui/screen";
import { SearchBar } from "@/components/ui/search-bar";
import { ErrorState, Loading } from "@/components/ui/state-view";
import { Text } from "@/components/ui/text";
import { useUnreadCount } from "@/hooks/use-account";
import { useHome } from "@/hooks/use-catalog";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { useAuthStore } from "@/lib/auth-store";
import { openBanner, openListing } from "@/lib/navigation";
import { colors, radius, spacing } from "@/lib/theme";

export default function HomeScreen() {
  const home = useHome();
  const name = useAuthStore((state) => state.user?.name.split(" ")[0]);
  const location = useDeliveryLocation();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [headerHeight, setHeaderHeight] = useState(0);
  const anchor = useRef(0);
  const [hidden, setHidden] = useState(false);
  const progress = useSharedValue(0);
  const scrollOffset = useSharedValue(0);
  const reduced = useReducedMotion();
  const hideHeader = hidden && !pickerOpen && home.isSuccess;
  useEffect(() => {
    progress.set(withTiming(hideHeader ? 1 : 0, { duration: reduced ? 0 : 150 }));
  }, [hideHeader, reduced, progress]);
  const animatedHeader = useAnimatedStyle(() => ({
    transform: [{ translateY: -Math.min(headerHeight, scrollOffset.get()) * progress.get() }],
  }));
  const unread = useUnreadCount();
  const { guard } = useRequireAuth();

  return (
    <Screen>
      <LineArt preset="home" />
      <Animated.View style={[styles.overlay, animatedHeader]} onLayout={event => setHeaderHeight(event.nativeEvent.layout.height)}>
        <View style={styles.headerWrap}>
          <HeaderRider />
          <Bunting style={styles.bunting} />
          <View style={styles.header}>
            <View style={styles.greeting}>
              <Logo variant="wordmark" height={28} />
              {location ? <LocationBar compact onPress={() => setPickerOpen(true)} /> : <Text variant="small" color={colors.ink500}>
                {name ? `Hello, ${name}` : "Your neighbourhood store"}
              </Text>}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Notifications"
              hitSlop={8}
              onPress={() =>
                guard(
                  () => router.push("/account/notifications"),
                  "Login to see your notifications",
                )
              }
              style={styles.bell}
            >
              <Bell size={22} color={colors.ink900} />
              {unread.data ? <View style={styles.unread} /> : null}
            </Pressable>
          </View>
        </View>
        <View style={styles.search}>
          {!location && <LocationBar onPress={() => setPickerOpen(true)} />}
          <SearchBar />
        </View>
      </Animated.View>
      <LocationSheet visible={pickerOpen} onClose={() => setPickerOpen(false)} />
      {home.isPending ? (
        <View style={{ flex: 1, paddingTop: headerHeight }}><Loading layout="home" /></View>
      ) : home.isError ? (
        <View style={{ flex: 1, paddingTop: headerHeight }}><ErrorState error={home.error} onRetry={() => home.refetch()} /></View>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.content, { paddingTop: headerHeight }]}
          scrollEventThrottle={16}
          onScroll={({ nativeEvent: event }) => {
            const y = Math.max(0, Math.min(event.contentOffset.y, event.contentSize.height - event.layoutMeasurement.height));
            scrollOffset.set(y);
            if (pickerOpen || y === 0) {
              anchor.current = y;
              setHidden(false);
            } else if (hidden ? anchor.current - y >= 8 : y - anchor.current >= 20) {
              anchor.current = y;
              setHidden(!hidden);
            } else {
              anchor.current = hidden ? Math.max(anchor.current, y) : Math.min(anchor.current, y);
            }
          }}
          refreshControl={
            <RefreshControl
              refreshing={home.isRefetching}
              onRefresh={() => home.refetch()}
              tintColor={colors.brand600}
            />
          }
        >
          <CategoryStrip categories={home.data.categories} />
          <BannerCarousel banners={home.data.banners.carousel} />
          <DailyEssentials plans={home.data.dailyEssentials ?? []} />
          <NearbyShops shops={home.data.shops ?? []} />
          {home.data.rails.map((rail, i) => (
            <View key={rail.key} style={styles.section}>
              <ProductRail
                title={rail.title}
                products={rail.items}
                onSeeAll={() => openListing(rail.query, rail.title)}
              />
              {home.data.banners.strip[i] ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => openBanner(home.data.banners.strip[i])}
                  style={styles.strip}
                >
                  <Text variant="h3">{home.data.banners.strip[i].title}</Text>
                  {home.data.banners.strip[i].subtitle ? (
                    <Text variant="small" color={colors.ink700}>
                      {home.data.banners.strip[i].subtitle}
                    </Text>
                  ) : null}
                </Pressable>
              ) : null}
            </View>
          ))}
        </ScrollView>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  overlay: { position: "absolute", top: 0, left: 0, right: 0, zIndex: 2, backgroundColor: colors.canvas },
  headerWrap: { position: "relative", paddingBottom: spacing.xs },
  bunting: { position: "absolute", top: 0, left: 0, right: 0 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
  },
  greeting: { flex: 1, gap: spacing.xs },
  bell: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  unread: {
    position: "absolute",
    top: 9,
    right: 10,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.danger,
  },
  search: { padding: spacing.lg, paddingBottom: spacing.md, gap: spacing.md },
  content: { gap: spacing.xxl, paddingBottom: BASKET_CLEARANCE },
  section: { gap: spacing.xxl },
  strip: {
    marginHorizontal: spacing.lg,
    padding: spacing.lg,
    borderRadius: radius.card,
    backgroundColor: colors.brand100,
    gap: 2,
  },
});
