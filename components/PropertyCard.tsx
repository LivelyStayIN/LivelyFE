import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useCallback } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { useApp } from "@/context/AppContext";
import { Property, formatPrice } from "@/data/properties";
import { useColors } from "@/hooks/useColors";

interface Props {
  property: Property;
  onPress?: () => void;
  variant?: "list" | "grid";
}

function PropertyCard({ property, onPress, variant = "list" }: Props) {
  const colors = useColors();
  const router = useRouter();
  const { isFavorite, toggleFavorite, addRecentlyViewed, isPropertyBoostActive } = useApp();
  const fav = isFavorite(property.id);
  const isBoosted = isPropertyBoostActive(property.id);

  const handlePress = useCallback(() => {
    addRecentlyViewed(property.id);
    if (onPress) {
      onPress();
    } else {
      router.push(`/property/${property.id}` as any);
    }
  }, [property.id, onPress, addRecentlyViewed, router]);

  const handleFav = useCallback(
    (e: any) => {
      e.stopPropagation?.();
      toggleFavorite(property.id);
    },
    [property.id, toggleFavorite]
  );

  return (
    <View
      style={[
        styles.card,
        variant === "grid" && styles.gridCard,
        { backgroundColor: colors.background, borderColor: colors.border },
      ]}
    >
      <View style={styles.imgWrapper}>
        <Pressable
          onPress={handlePress}
          style={styles.imagePressable}
          accessibilityRole="button"
          accessibilityLabel={`Open ${property.title}`}
        >
          <Image
            source={{ uri: property.image }}
            style={[styles.img, variant === "grid" && styles.gridImg]}
            resizeMode="cover"
          />
        </Pressable>
        <View pointerEvents="none" style={[styles.typeBadge, { backgroundColor: colors.dark }]}>
          <Text style={styles.typeBadgeText}>
            {property.listing_type === "rent" ? "RENT" : "SALE"}
          </Text>
        </View>
        {isBoosted && (
          <View style={[styles.boostedBadge, { backgroundColor: colors.primary }]}>
            <Feather name="trending-up" size={10} color="#fff" />
            <Text style={styles.typeBadgeText}>BOOSTED</Text>
          </View>
        )}
        <Pressable
          onPress={handleFav}
          style={[
            styles.favBtn,
            {
              backgroundColor: variant === "grid"
                ? "rgba(255,255,255,0.94)"
                : fav ? colors.primary : "rgba(0,0,0,0.45)",
            },
          ]}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={fav ? "Remove from saved properties" : "Save property"}
        >
          <Feather name="heart" size={14} color={variant === "grid" && !fav ? colors.foreground : "#fff"} />
        </Pressable>
      </View>
      <Pressable
        onPress={handlePress}
        accessibilityRole="button"
        accessibilityLabel={`Open ${property.title}`}
        style={({ pressed }) => [
          styles.body,
          variant === "grid" && styles.gridBody,
          { opacity: pressed ? 0.9 : 1 },
        ]}
      >
        <View style={styles.priceRow}>
          <Text style={[styles.price, variant === "grid" && styles.gridPrice, { color: colors.foreground }]}>
            {formatPrice(property.price, property.listing_type)}
          </Text>
          <Text style={[styles.bhk, variant === "grid" && styles.gridBhk, { color: colors.mutedForeground }]}>
            {property.bhk} BHK
          </Text>
        </View>
        {variant === "grid" && (
          <Text style={[styles.gridTitle, { color: colors.foreground }]} numberOfLines={2}>
            {property.title}
          </Text>
        )}
        <Text style={[styles.locality, { color: colors.mutedForeground }]} numberOfLines={1}>
          {property.locality}, {property.city}
        </Text>
        <View style={styles.badges}>
          <View style={[styles.badge, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Feather name="maximize" size={10} color={colors.mutedForeground} />
            <Text style={[styles.badgeText, { color: colors.foreground }]}>{property.area_sqft} sqft</Text>
          </View>
          <View style={[styles.badge, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Feather name="package" size={10} color={colors.mutedForeground} />
            <Text style={[styles.badgeText, { color: colors.foreground }]}>{property.furnishing}</Text>
          </View>
        </View>
      </Pressable>
    </View>
  );
}

export default React.memo(PropertyCard);

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: "hidden",
    marginBottom: 16,
  },
  gridCard: { marginBottom: 12, borderRadius: 14 },
  imgWrapper: { position: "relative" },
  imagePressable: { width: "100%" },
  img: { width: "100%", height: 180 },
  gridImg: { height: 132 },
  typeBadge: {
    position: "absolute",
    top: 10,
    left: 10,
    borderRadius: 99,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  typeBadgeText: { color: "#fff", fontSize: 9, fontWeight: "800", letterSpacing: 0.5 },
  boostedBadge: {
    position: "absolute",
    top: 34,
    left: 10,
    borderRadius: 99,
    paddingHorizontal: 8,
    paddingVertical: 3,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  favBtn: {
    position: "absolute",
    top: 10,
    right: 10,
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  body: { padding: 14 },
  gridBody: { padding: 10 },
  priceRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 4,
  },
  price: { fontSize: 20, fontWeight: "900" },
  gridPrice: { fontSize: 16 },
  bhk: { fontSize: 13, fontWeight: "600" },
  gridBhk: { fontSize: 11 },
  gridTitle: { fontSize: 13, fontWeight: "700", lineHeight: 17, marginBottom: 3 },
  locality: { fontSize: 13, fontWeight: "500", marginBottom: 10 },
  badges: { flexDirection: "row", gap: 6, flexWrap: "wrap" },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  badgeText: { fontSize: 11, fontWeight: "600" },
});
