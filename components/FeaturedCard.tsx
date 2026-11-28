import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React from "react";
import { Image, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useApp } from "@/context/AppContext";
import { Property, formatPrice } from "@/data/properties";
import { useColors } from "@/hooks/useColors";

interface Props {
  property: Property;
  distanceKm?: number;
}

export default function FeaturedCard({ property, distanceKm }: Props) {
  const colors = useColors();
  const router = useRouter();
  const { width: screenWidth } = useWindowDimensions();
  const { isFavorite, toggleFavorite, addRecentlyViewed } = useApp();
  const fav = isFavorite(property.id);

  const CARD_GAP = 12;
  const PADDING_LEFT = 20;
  const PADDING_RIGHT = 8;
  const cardWidth = (screenWidth - PADDING_LEFT - PADDING_RIGHT - CARD_GAP) / 2;

  const handlePress = () => {
    addRecentlyViewed(property.id);
    router.push(`/property/${property.id}` as any);
  };

  return (
    <Pressable
      onPress={handlePress}
      style={({ pressed }) => [
        styles.card,
        {
          width: cardWidth,
          backgroundColor: colors.background,
          borderColor: colors.border,
          opacity: pressed ? 0.95 : 1,
        },
      ]}
    >
      <View style={styles.imgWrapper}>
        <Image source={{ uri: property.image }} style={styles.img} resizeMode="cover" />
        <View style={[styles.typeBadge, { backgroundColor: colors.dark }]}>
          <Text style={styles.typeBadgeText}>{property.listing_type === "rent" ? "RENT" : "SALE"}</Text>
        </View>
        <Pressable
          onPress={(e) => { e.stopPropagation?.(); toggleFavorite(property.id); }}
          style={[styles.favBtn, { backgroundColor: fav ? colors.primary : "rgba(0,0,0,0.45)" }]}
          hitSlop={8}
        >
          <Feather name="heart" size={12} color="#fff" />
        </Pressable>
      </View>
      <View style={styles.body}>
        <Text style={[styles.price, { color: colors.foreground }]}>{formatPrice(property.price, property.listing_type)}</Text>
        <Text style={[styles.sub, { color: colors.mutedForeground }]} numberOfLines={1}>
          {property.bhk} BHK · {property.locality}
          {distanceKm !== undefined ? ` · ${distanceKm.toFixed(1)} km` : ""}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    marginRight: 12,
    borderRadius: 14,
    borderWidth: 1,
    overflow: "hidden",
  },
  imgWrapper: {
    position: "relative",
  },
  img: {
    width: "100%",
    height: 130,
  },
  typeBadge: {
    position: "absolute",
    top: 8,
    left: 8,
    borderRadius: 99,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  typeBadgeText: {
    color: "#fff",
    fontSize: 9,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  favBtn: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  body: {
    padding: 10,
  },
  price: {
    fontSize: 15,
    fontWeight: "900",
  },
  sub: {
    fontSize: 11,
    marginTop: 2,
  },
});
