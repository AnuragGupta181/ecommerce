import { Image } from "expo-image";
import { router } from "expo-router";
import { Heart } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { PressScale } from "@/components/ui/press-scale";
import { Price } from "@/components/ui/price";
import { Text } from "@/components/ui/text";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { useAddToCartResolvingShop } from "@/hooks/use-cart";
import { useToggleWishlist } from "@/hooks/use-wishlist";
import { formatDistance } from "@/lib/geo";
import { colors, fonts, radius, spacing } from "@/lib/theme";
import type { ProductCard as Card } from "@/lib/types";

const STAR = require("../../../assets/icons/star-icons8.png");

/** A card can add straight to the basket only when there is nothing to choose first. */
function quickAddVariant(product: Card): string | null {
  if (!product.inStock || !product.defaultVariantId || product.variantCount > 1) return null;
  if (product.shop && product.shop.label !== "AVAILABLE") return null;
  return product.defaultVariantId;
}

export function ProductCard({ product, width }: { product: Card; width?: number }) {
  const { guard } = useRequireAuth();
  const toggle = useToggleWishlist();
  const addToCart = useAddToCartResolvingShop();
  const variantId = quickAddVariant(product);
  const open = () => router.push(`/product/${product.slug}`);

  return (
    <View style={[styles.card, width ? { width } : styles.flex]}>
      <PressScale accessibilityRole="button" accessibilityLabel={product.name} onPress={open}>
        <View style={styles.imageBox}>
          <Image source={product.imageUrl} style={styles.image} contentFit="contain" transition={150} />
          {!product.inStock ? (
            <View style={styles.soldOut}>
              <Text variant="small" color={colors.danger}>
                Out of stock
              </Text>
            </View>
          ) : null}
        </View>
        <View style={styles.body}>
          {product.brand ? (
            <Text variant="small" color={colors.ink500} numberOfLines={1}>
              {product.brand}
            </Text>
          ) : null}
          <Text numberOfLines={2} style={styles.name}>
            {product.name}
          </Text>
          {product.ratingCount > 0 ? (
            <View style={styles.rating} accessible accessibilityLabel={`${product.ratingAvg.toFixed(1)} stars, ${product.ratingCount} ratings`}>
              <Image source={STAR} style={styles.star} contentFit="contain" />
              <Text variant="small" color={colors.ink700}>
                {product.ratingAvg.toFixed(1)} ({product.ratingCount})
              </Text>
            </View>
          ) : null}
          <Price price={product.price} mrp={product.mrp} discountPercent={product.discountPercent} />
          {product.shop ? (
            <Text variant="small" color={product.shop.label === "AVAILABLE" ? colors.ink500 : colors.warning} numberOfLines={1}>
              {[product.shop.vendorName, formatDistance(product.shop.distanceKm), SHOP_STATE[product.shop.label]].filter(Boolean).join(" · ")}
              {product.shopCount && product.shopCount > 1 ? ` +${product.shopCount - 1}` : ""}
            </Text>
          ) : null}
        </View>
      </PressScale>
      {/* Siblings, not children: react-native-web renders Pressable as <button>, and buttons cannot nest. */}
      <View style={styles.action}>
        {variantId ? (
          <PressScale
            accessibilityRole="button"
            accessibilityLabel={`Add to basket: ${product.name}`}
            accessibilityState={{ busy: addToCart.isPending }}
            disabled={addToCart.isPending}
            onPress={() => guard(() => addToCart.add({ variantId, quantity: 1 }), "Login to add items to your cart")}
            style={[styles.addButton, addToCart.isPending && styles.busy]}
          >
            <Text variant="small" color={colors.onBrand} style={styles.buttonText}>
              {addToCart.isPending ? "Adding…" : "Add to basket"}
            </Text>
          </PressScale>
        ) : (
          <PressScale accessibilityRole="button" accessibilityLabel={`View details: ${product.name}`} onPress={open} style={styles.viewButton}>
            <Text variant="small" color={colors.brand500} style={styles.buttonText}>
              {product.inStock && product.variantCount > 1 ? "Choose options" : "View details"}
            </Text>
          </PressScale>
        )}
      </View>
      <PressScale
        accessibilityRole="button"
        accessibilityLabel={product.isWishlisted ? "Remove from wishlist" : "Add to wishlist"}
        hitSlop={4}
        style={styles.heart}
        onPress={() => guard(() => toggle.mutate({ productId: product.id, wishlisted: product.isWishlisted }), "Login to save items to your wishlist")}
      >
        <Heart size={18} color={product.isWishlisted ? colors.danger : colors.ink500} fill={product.isWishlisted ? colors.danger : "transparent"} />
      </PressScale>
    </View>
  );
}

const SHOP_STATE = { AVAILABLE: null, CLOSED: "closed now", OUT_OF_STOCK: "out of stock", TOO_FAR: "too far" } as const;

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.card, borderWidth: 1, borderColor: colors.line, overflow: "hidden" },
  // Caps a lone last item in a two-column grid at half width.
  flex: { flex: 1, maxWidth: "50%" },
  imageBox: { aspectRatio: 1, backgroundColor: colors.imageWell },
  image: { flex: 1, margin: spacing.sm },
  heart: { position: "absolute", top: 6, right: 6, width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  soldOut: { position: "absolute", left: 8, bottom: 8, backgroundColor: colors.dangerSoft, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  body: { padding: spacing.md, paddingBottom: spacing.sm, gap: 4 },
  name: { minHeight: 40, fontFamily: fonts.bodyBold },
  rating: { flexDirection: "row", alignItems: "center", gap: 4 },
  star: { width: 14, height: 14 },
  action: { paddingHorizontal: spacing.md, paddingBottom: spacing.md },
  addButton: { minHeight: 44, borderRadius: radius.control, backgroundColor: colors.brand500, alignItems: "center", justifyContent: "center", paddingHorizontal: spacing.sm },
  viewButton: { minHeight: 44, borderRadius: radius.control, borderWidth: 1, borderColor: colors.brand500, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center", paddingHorizontal: spacing.sm },
  buttonText: { fontFamily: fonts.bodyBold, fontSize: 13 },
  busy: { opacity: 0.7 },
});
