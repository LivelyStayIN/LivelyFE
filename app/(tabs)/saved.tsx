import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import {
  Image,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import PropertyCard from "@/components/PropertyCard";
import { useApp } from "@/context/AppContext";
import { PGListing } from "@/data/pgListings";
import { Property } from "@/data/properties";
import { useColors } from "@/hooks/useColors";

type SectionItem =
  | { kind: "property"; property: Property }
  | { kind: "pg"; listing: PGListing };

export default function SavedScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const {
    properties,
    pgListings,
    favorites,
    savedPGs,
    isLoggedIn,
    contactAccess,
    isPGFavorite,
    togglePGFavorite,
  } = useApp();
  const [activeSection, setActiveSection] = useState<"saved" | "contact-viewed">("saved");
  const [activeSavedType, setActiveSavedType] = useState<"flats" | "pg">("flats");
  const [activeContactType, setActiveContactType] = useState<"flats" | "pg">("flats");

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const tabBarHeight = Platform.OS === "web" ? 84 : 60 + insets.bottom;

  const savedFlatItems: SectionItem[] = properties
    .filter((property) => favorites.includes(property.id))
    .map((property) => ({ kind: "property", property }));
  const propertyById = new Map(properties.map((property) => [property.id, property]));
  const pgById = new Map(pgListings.map((listing) => [listing.id, listing]));
  const savedPGItems: SectionItem[] = savedPGs.flatMap((id) => {
    const listing = pgById.get(id);
    return listing ? [{ kind: "pg", listing }] : [];
  });
  const contactViewedItems = contactAccess.unlockedContactKeys
    .slice()
    .reverse()
    .flatMap((key): SectionItem[] => {
      if (key.startsWith("property:")) {
        const property = propertyById.get(key.slice("property:".length));
        return property ? [{ kind: "property", property }] : [];
      }
      if (key.startsWith("pg:")) {
        const listing = pgById.get(key.slice("pg:".length));
        return listing ? [{ kind: "pg", listing }] : [];
      }
      return [];
    });
  const contactViewedFlats = contactViewedItems.filter(
    (item): item is Extract<SectionItem, { kind: "property" }> => item.kind === "property"
  );
  const contactViewedPGs = contactViewedItems.filter(
    (item): item is Extract<SectionItem, { kind: "pg" }> => item.kind === "pg"
  );
  const savedItemsCount = savedFlatItems.length + savedPGItems.length;

  if (!isLoggedIn) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={[styles.header, { paddingTop: topPad + 10 }]}>
          <Text style={[styles.title, { color: colors.foreground }]}>Saved properties</Text>
        </View>
        <View style={styles.gate}>
          <View style={[styles.gateIcon, { backgroundColor: colors.primaryLight }]}>
            <Feather name="heart" size={32} color={colors.primary} />
          </View>
          <Text style={[styles.gateTitle, { color: colors.foreground }]}>Save your favourites</Text>
          <Text style={[styles.gateSub, { color: colors.mutedForeground }]}>
            Sign in to shortlist properties and access them anytime.
          </Text>
          <Pressable
            onPress={() => router.push("/auth/login" as any)}
            style={({ pressed }) => [
              styles.gateBtn,
              { backgroundColor: colors.primary, opacity: pressed ? 0.9 : 1 },
            ]}
          >
            <Text style={styles.gateBtnText}>Sign in to continue</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const renderSectionItem = ({ item }: { item: SectionItem }) =>
    item.kind === "property" ? (
      <PropertyCard property={item.property} variant="grid" />
    ) : (
      <View style={[styles.pgCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.pgImageWrap}>
          <Pressable
            onPress={() => router.push(`/pg/${item.listing.id}` as any)}
            style={styles.pgImagePressable}
            accessibilityRole="button"
            accessibilityLabel={`Open ${item.listing.name} listing`}
          >
            <Image
              source={{ uri: item.listing.image }}
              style={styles.pgImage}
              resizeMode="cover"
              accessibilityLabel={`${item.listing.name} photo`}
            />
          </Pressable>
          <Pressable
            onPress={(event) => {
              event.stopPropagation();
              void togglePGFavorite(item.listing.id);
            }}
            style={[styles.pgFavoriteButton, { backgroundColor: "rgba(255,255,255,0.94)" }]}
            accessibilityRole="button"
            accessibilityState={{ selected: isPGFavorite(item.listing.id) }}
            accessibilityLabel={
              isPGFavorite(item.listing.id) ? "Remove PG from saved properties" : "Save PG property"
            }
            testID={`saved-list-pg-${item.listing.id}`}
            hitSlop={6}
          >
            <Feather
              name="heart"
              size={16}
              color={isPGFavorite(item.listing.id) ? colors.primary : colors.foreground}
            />
          </Pressable>
        </View>
        <Pressable
          onPress={() => router.push(`/pg/${item.listing.id}` as any)}
          style={styles.pgCopy}
          accessibilityRole="button"
          accessibilityLabel={`Open ${item.listing.name} details`}
        >
          <Text style={[styles.pgPrice, { color: colors.foreground }]} numberOfLines={1}>
            ₹{item.listing.price.toLocaleString("en-IN")}/mo
          </Text>
          <Text style={[styles.pgName, { color: colors.foreground }]} numberOfLines={2}>
            {item.listing.name}
          </Text>
          <Text style={[styles.pgLocation, { color: colors.mutedForeground }]} numberOfLines={1}>
            {item.listing.locality}, {item.listing.city}
          </Text>
          <Text style={[styles.pgDetails, { color: colors.mutedForeground }]} numberOfLines={1}>
            {item.listing.roomType} sharing
          </Text>
        </Pressable>
      </View>
    );

  const renderEmptySection = (
    collection: "saved" | "contact-viewed",
    type: "flats" | "pg"
  ) => {
    const isSaved = collection === "saved";
    const isPG = type === "pg";
    return (
    <View
      style={[
        styles.sectionEmpty,
        { backgroundColor: colors.card, borderColor: colors.border },
      ]}
    >
      <Feather
        name={isPG ? "users" : isSaved ? "heart" : "home"}
        size={20}
        color={colors.mutedForeground}
      />
      <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
        {isSaved
          ? isPG ? "No saved PGs" : "No saved flats"
          : isPG ? "No PG contacts viewed" : "No flats with viewed contacts"}
      </Text>
      <Text style={[styles.emptySub, { color: colors.mutedForeground }]}>
        {isSaved
          ? `Tap the heart on a ${isPG ? "PG" : "flat"} to save it here.`
          : `Unlocked ${isPG ? "PG" : "flat"} contacts will appear here.`}
      </Text>
      {isSaved && (
        <Pressable
          onPress={() => router.push((isPG ? "/search-pg" : "/search") as any)}
          style={({ pressed }) => [
            styles.browseBtn,
            { backgroundColor: colors.primary, opacity: pressed ? 0.9 : 1 },
          ]}
        >
          <Text style={styles.browseBtnText}>{isPG ? "Browse PGs" : "Browse flats"}</Text>
        </Pressable>
      )}
    </View>
    );
  };

  const activeItems =
    activeSection === "saved"
      ? activeSavedType === "flats"
        ? savedFlatItems
        : savedPGItems
      : activeContactType === "flats"
        ? contactViewedFlats
        : contactViewedPGs;
  const activeType = activeSection === "saved" ? activeSavedType : activeContactType;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { paddingTop: topPad + 10 }]}>
        <Text style={[styles.title, { color: colors.foreground }]}>Saved properties</Text>
      </View>

      <View style={[styles.toggle, { backgroundColor: colors.muted }]}>
        {(["saved", "contact-viewed"] as const).map((section) => {
          const selected = activeSection === section;
          const count = section === "saved" ? savedItemsCount : contactViewedItems.length;
          return (
            <Pressable
              key={section}
              onPress={() => setActiveSection(section)}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={`${section === "saved" ? "Saved" : "Contact Viewed"}, ${count} listings`}
              testID={`saved-section-${section}`}
              style={[
                styles.toggleButton,
                selected && {
                  backgroundColor: colors.background,
                  shadowColor: "#000",
                  shadowOpacity: 0.1,
                  shadowRadius: 4,
                  shadowOffset: { width: 0, height: 1 },
                  elevation: 2,
                },
              ]}
            >
              <Text
                style={[
                  styles.toggleText,
                  { color: selected ? colors.foreground : colors.mutedForeground },
                ]}
                numberOfLines={1}
              >
                {section === "saved" ? "Saved" : "Contact Viewed"}
              </Text>
              <Text
                style={[
                  styles.toggleCount,
                  { color: selected ? colors.primary : colors.mutedForeground },
                ]}
              >
                {count}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {(activeSection === "saved" || activeSection === "contact-viewed") && (
        <View style={[styles.subToggle, { backgroundColor: colors.muted }]}>
          {(["flats", "pg"] as const).map((type) => {
            const selected = activeSection === "saved"
              ? activeSavedType === type
              : activeContactType === type;
            const count = activeSection === "saved"
              ? type === "flats" ? savedFlatItems.length : savedPGItems.length
              : type === "flats" ? contactViewedFlats.length : contactViewedPGs.length;
            return (
              <Pressable
                key={type}
                onPress={() => {
                  if (activeSection === "saved") setActiveSavedType(type);
                  else setActiveContactType(type);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                accessibilityLabel={`${type === "flats" ? "Flats" : "PG"}, ${count} ${activeSection === "saved" ? "saved listings" : "viewed contacts"}`}
                testID={`${activeSection}-${type}`}
                style={[
                  styles.subToggleButton,
                  selected && {
                    backgroundColor: colors.background,
                    shadowColor: "#000",
                    shadowOpacity: 0.08,
                    shadowRadius: 3,
                    shadowOffset: { width: 0, height: 1 },
                    elevation: 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.toggleText,
                    { color: selected ? colors.foreground : colors.mutedForeground },
                  ]}
                >
                  {type === "flats" ? "Flats" : "PG"}
                </Text>
                <Text
                  style={[
                    styles.toggleCount,
                    { color: selected ? colors.primary : colors.mutedForeground },
                  ]}
                >
                  {count}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}

      <FlatList<SectionItem>
        key={`${activeSection}-${activeType}`}
        data={activeItems}
        renderItem={({ item }) => (
          <View style={styles.gridCardWrapper}>{renderSectionItem({ item })}</View>
        )}
        keyExtractor={(item) =>
          item.kind === "property"
            ? `property-${item.property.id}`
            : `pg-${item.listing.id}`
        }
        numColumns={2}
        ListEmptyComponent={() => renderEmptySection(activeSection, activeType)}
        contentContainerStyle={[
          styles.gridListContent,
          { paddingBottom: tabBarHeight + 20 },
        ]}
        showsVerticalScrollIndicator={false}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: 20, paddingBottom: 12 },
  title: { fontSize: 22, fontWeight: "900" },
  toggle: {
    flexDirection: "row",
    marginHorizontal: 20,
    borderRadius: 10,
    padding: 3,
    marginBottom: 12,
  },
  subToggle: {
    flexDirection: "row",
    marginHorizontal: 20,
    marginTop: -4,
    marginBottom: 12,
    borderRadius: 10,
    padding: 3,
  },
  subToggleButton: {
    flex: 1,
    height: 34,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 6,
  },
  toggleButton: {
    flex: 1,
    height: 38,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 6,
  },
  toggleText: { fontSize: 13, fontWeight: "700", flexShrink: 1 },
  toggleCount: { fontSize: 11, fontWeight: "800" },
  gridListContent: { paddingHorizontal: 14 },
  gridCardWrapper: { flex: 1, minWidth: 0, paddingHorizontal: 5 },
  pgCard: {
    marginBottom: 12,
    borderWidth: 1,
    borderRadius: 14,
    overflow: "hidden",
  },
  pgImageWrap: { position: "relative" },
  pgImagePressable: { width: "100%" },
  pgImage: { width: "100%", height: 112, backgroundColor: "#E9E9E9" },
  pgFavoriteButton: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  pgCopy: { padding: 9 },
  pgPrice: { fontSize: 13, fontWeight: "900", marginBottom: 4 },
  pgName: { fontSize: 12, fontWeight: "800", lineHeight: 16 },
  pgLocation: { fontSize: 10, marginTop: 4 },
  pgDetails: { fontSize: 10, fontWeight: "600", marginTop: 5 },
  sectionEmpty: {
    alignItems: "center",
    marginTop: 4,
    paddingHorizontal: 8,
    paddingVertical: 16,
    borderWidth: 1,
    borderRadius: 14,
  },
  gate: {
    flex: 1,
    alignItems: "center",
    paddingHorizontal: 30,
    paddingTop: 60,
  },
  gateIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
  },
  gateTitle: { fontSize: 20, fontWeight: "800", marginBottom: 8 },
  gateSub: { fontSize: 14, textAlign: "center", lineHeight: 22, marginBottom: 24 },
  gateBtn: {
    paddingHorizontal: 24,
    height: 52,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  gateBtnText: { color: "#fff", fontSize: 15, fontWeight: "800" },
  emptyTitle: { fontSize: 12, fontWeight: "700", marginTop: 10, marginBottom: 5, textAlign: "center" },
  emptySub: { fontSize: 10, textAlign: "center", lineHeight: 15 },
  browseBtn: {
    paddingHorizontal: 10,
    height: 32,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 12,
  },
  browseBtnText: { color: "#fff", fontSize: 11, fontWeight: "800" },
});
