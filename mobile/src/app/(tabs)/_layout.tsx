import { usePathname } from "expo-router";
import { TabList, TabSlot, TabTrigger, Tabs } from "expo-router/ui";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FloatingBasket } from "@/components/navigation/floating-basket";
import { PillTab, PILL_BAR_HEIGHT, pillBarStyles } from "@/components/navigation/pill-tab-bar";

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const barBottom = insets.bottom + 16;

  return (
    <Tabs>
      {/* The slot's default flexShrink: 0 lets a tab grow to its content height on web, so nothing scrolls. */}
      <TabSlot style={{ flexShrink: 1, minHeight: 0 }} />
      <TabList style={[pillBarStyles.bar, { bottom: barBottom }]}>
        <TabTrigger name="index" href="/" asChild>
          <PillTab icon="house" label="Home" />
        </TabTrigger>
        <TabTrigger name="categories" href="/categories" asChild>
          <PillTab icon="grid" label="Categories" />
        </TabTrigger>
        <TabTrigger name="wishlist" href="/wishlist" asChild>
          <PillTab icon="heart" label="Wishlist" />
        </TabTrigger>
        {/* The basket stays a tab route but is opened from the floating basket, not the bar. */}
        <TabTrigger name="cart" href="/cart" style={{ display: "none" }} />
        <TabTrigger name="account" href="/account" asChild>
          <PillTab icon="user" label="Account" />
        </TabTrigger>
      </TabList>
      {pathname.startsWith("/cart") ? null : <FloatingBasket bottom={barBottom + PILL_BAR_HEIGHT + 8} />}
    </Tabs>
  );
}
