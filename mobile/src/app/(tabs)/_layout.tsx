import { TabList, TabSlot, TabTrigger, Tabs } from "expo-router/ui";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PillTab, pillBarStyles } from "@/components/navigation/pill-tab-bar";
import { useCartCount } from "@/hooks/use-cart";

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const cartCount = useCartCount();

  return (
    <Tabs>
      {/* The slot's default flexShrink: 0 lets a tab grow to its content height on web, so nothing scrolls. */}
      <TabSlot style={{ flexShrink: 1, minHeight: 0 }} />
      <TabList style={[pillBarStyles.bar, { bottom: insets.bottom + 16 }]}>
        <TabTrigger name="index" href="/" asChild>
          <PillTab icon="house" label="Home" />
        </TabTrigger>
        <TabTrigger name="categories" href="/categories" asChild>
          <PillTab icon="grid" label="Categories" />
        </TabTrigger>
        <TabTrigger name="wishlist" href="/wishlist" asChild>
          <PillTab icon="heart" label="Wishlist" />
        </TabTrigger>
        <TabTrigger name="cart" href="/cart" asChild>
          <PillTab icon="cart" label="Cart" badge={cartCount.data} />
        </TabTrigger>
        <TabTrigger name="account" href="/account" asChild>
          <PillTab icon="user" label="Account" />
        </TabTrigger>
      </TabList>
    </Tabs>
  );
}
