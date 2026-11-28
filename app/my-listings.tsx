import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useApp } from "@/context/AppContext";
import { Property } from "@/data/properties";
import { useColors } from "@/hooks/useColors";

type StatusFilter = "all" | "active" | "rented" | "sold";

const STATUS_CONFIG = {
  active: { label: "Active", color: "#00C853", bg: "#E8F9EF" },
  rented: { label: "Rented", color: "#1D4ED8", bg: "#EFF6FF" },
  sold: { label: "Sold", color: "#757575", bg: "#F5F5F5" },
};

export default function MyListingsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const {
    properties,
    propertiesLoading,
    propertiesError,
    deleteProperty,
    updatePropertyStatus,
    user,
  } = useApp();

  const [filter, setFilter] = useState<StatusFilter>("all");

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;

  const myListings = properties.filter((p) => p.owner_id === user?.id);
  const filtered =
    filter === "all" ? myListings : myListings.filter((p) => (p.status ?? "active") === filter);

  const counts = {
    all: myListings.length,
    active: myListings.filter((p) => (p.status ?? "active") === "active").length,
    rented: myListings.filter((p) => p.status === "rented").length,
    sold: myListings.filter((p) => p.status === "sold").length,
  };

  const handleDelete = (prop: Property) => {
    Alert.alert(
      "Delete listing",
      `Remove "${prop.title}" from your listings? This cannot be undone.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              await deleteProperty(prop.id);
            } catch (error) {
              Alert.alert(
                "Delete failed",
                error instanceof Error ? error.message : "The listing could not be deleted."
              );
            }
          },
        },
      ]
    );
  };

  const handleStatusChange = (prop: Property) => {
    const current = prop.status ?? "active";
    const options = (
      [
        { text: "Mark as Active", status: "active" as const },
        { text: "Mark as Rented", status: "rented" as const },
        { text: "Mark as Sold", status: "sold" as const },
      ] satisfies { text: string; status: Property["status"] }[]
    ).filter((o) => o.status !== current);

    Alert.alert(
      "Update status",
      `Current status: ${STATUS_CONFIG[current].label}`,
      [
        ...options.map((o) => ({
          text: o.text,
          onPress: async () => {
            try {
              await updatePropertyStatus(prop.id, o.status);
            } catch (error) {
              Alert.alert(
                "Update failed",
                error instanceof Error ? error.message : "The listing status could not be updated."
              );
            }
          },
        })),
        { text: "Cancel", style: "cancel" as const },
      ]
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { paddingTop: topPad + 10 }]}>
        <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={12}>
          <Feather name="arrow-left" size={20} color={colors.foreground} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: colors.foreground }]}>My Listings</Text>
          <Text style={[styles.sub, { color: colors.mutedForeground }]}>
            {myListings.length} propert{myListings.length === 1 ? "y" : "ies"} listed
          </Text>
        </View>
        <Pressable
          onPress={() => router.push("/(tabs)/list" as any)}
          style={[styles.addBtn, { backgroundColor: colors.primary }]}
        >
          <Feather name="plus" size={16} color="#fff" />
          <Text style={styles.addBtnText}>Add</Text>
        </Pressable>
      </View>

      {myListings.length > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {(["all", "active", "rented", "sold"] as StatusFilter[]).map((f) => (
            <Pressable
              key={f}
              onPress={() => setFilter(f)}
              style={[
                styles.filterPill,
                {
                  backgroundColor: filter === f ? colors.primary : colors.background,
                  borderColor: filter === f ? colors.primary : colors.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.filterPillText,
                  { color: filter === f ? "#fff" : colors.mutedForeground },
                ]}
              >
                {f.charAt(0).toUpperCase() + f.slice(1)}
              </Text>
              <View
                style={[
                  styles.filterCount,
                  { backgroundColor: filter === f ? "rgba(255,255,255,0.3)" : colors.card },
                ]}
              >
                <Text
                  style={[
                    styles.filterCountText,
                    { color: filter === f ? "#fff" : colors.mutedForeground },
                  ]}
                >
                  {counts[f]}
                </Text>
              </View>
            </Pressable>
          ))}
        </ScrollView>
      )}

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: bottomPad + 20 }}
      >
        {myListings.length === 0 && (
          <View style={styles.empty}>
            <View style={[styles.emptyIcon, { backgroundColor: colors.primaryLight }]}>
              <Feather name="home" size={28} color={colors.primary} />
            </View>
            <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
              {propertiesError
                ? "Listings unavailable"
                : propertiesLoading
                  ? "Loading your listings..."
                  : "No listings yet"}
            </Text>
            <Text style={[styles.emptySub, { color: colors.mutedForeground }]}>
              {propertiesError ??
                (propertiesLoading
                  ? "Please wait a moment."
                  : "Properties you list will appear here. Tap the button below to get started.")}
            </Text>
            {!propertiesError && !propertiesLoading && (
              <Pressable
                onPress={() => router.push("/(tabs)/list" as any)}
                style={({ pressed }) => [
                  styles.listBtn,
                  { backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1 },
                ]}
              >
                <Feather name="plus" size={16} color="#fff" />
                <Text style={styles.listBtnText}>List a Property</Text>
              </Pressable>
            )}
          </View>
        )}

        {filtered.length === 0 && myListings.length > 0 && (
          <View style={styles.empty}>
            <Feather name="filter" size={36} color={colors.mutedForeground} />
            <Text style={[styles.emptyTitle, { color: colors.foreground, marginTop: 16 }]}>
              No {filter} listings
            </Text>
            <Text style={[styles.emptySub, { color: colors.mutedForeground }]}>
              None of your properties have this status yet.
            </Text>
          </View>
        )}

        {filtered.map((prop) => {
          const status = prop.status ?? "active";
          const cfg = STATUS_CONFIG[status];
          return (
            <View
              key={prop.id}
              style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
            >
              <Pressable
                onPress={() =>
                  router.push({
                    pathname: "/property/[id]",
                    params: { id: prop.id, returnTo: "my-listings" },
                  } as any)
                }
                style={[styles.cardImagePlaceholder, { backgroundColor: colors.primaryLight }]}
                accessibilityRole="button"
                accessibilityLabel={`View ${prop.title}`}
                testID={`view-listing-image-${prop.id}`}
              >
                <Feather name="home" size={28} color={colors.primary} />
                <View style={[styles.statusBadge, { backgroundColor: cfg.bg }]}>
                  <View style={[styles.statusDot, { backgroundColor: cfg.color }]} />
                  <Text style={[styles.statusBadgeText, { color: cfg.color }]}>{cfg.label}</Text>
                </View>
              </Pressable>

              <View style={styles.cardBody}>
                <Pressable
                  onPress={() =>
                    router.push({
                      pathname: "/property/[id]",
                      params: { id: prop.id, returnTo: "my-listings" },
                    } as any)
                  }
                  accessibilityRole="button"
                  accessibilityLabel={`View details for ${prop.title}`}
                  testID={`view-listing-details-${prop.id}`}
                >
                  <Text style={[styles.cardTitle, { color: colors.foreground }]} numberOfLines={2}>
                    {prop.title}
                  </Text>
                  <View style={styles.metaRow}>
                    <Feather name="map-pin" size={12} color={colors.mutedForeground} />
                    <Text style={[styles.metaText, { color: colors.mutedForeground }]}>
                      {prop.locality}, {prop.city}
                    </Text>
                  </View>
                  <View style={styles.metaRow}>
                    <Feather name="home" size={12} color={colors.mutedForeground} />
                    <Text style={[styles.metaText, { color: colors.mutedForeground }]}>
                      {prop.bhk} BHK · {prop.area_sqft} sqft · {prop.furnishing}
                    </Text>
                  </View>
                  <View style={styles.priceRow}>
                    <Text style={[styles.price, { color: colors.primary }]}>
                      {"\u20B9"}{prop.price.toLocaleString("en-IN")}
                      <Text style={[styles.priceSuffix, { color: colors.mutedForeground }]}>
                        {prop.listing_type === "rent" ? "/mo" : ""}
                      </Text>
                    </Text>
                    <View style={[styles.typeBadge, { backgroundColor: prop.listing_type === "rent" ? colors.primaryLight : "#1A1A1A" }]}>
                      <Text style={[styles.typeBadgeText, { color: prop.listing_type === "rent" ? colors.primaryDark : "#fff" }]}>
                        {prop.listing_type === "rent" ? "RENT" : "SELL"}
                      </Text>
                    </View>
                  </View>
                </Pressable>

                <View style={styles.actions}>
                  <Pressable
                    onPress={() =>
                      router.push({
                        pathname: "/(tabs)/list",
                        params: { editId: prop.id },
                      } as any)
                    }
                    style={[styles.actionBtn, { borderColor: colors.border }]}
                    accessibilityRole="button"
                    accessibilityLabel={`Edit ${prop.title}`}
                    testID={`edit-listing-${prop.id}`}
                  >
                    <Feather name="edit-2" size={14} color={colors.foreground} />
                    <Text style={[styles.actionBtnText, { color: colors.foreground }]}>Edit</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => handleStatusChange(prop)}
                    style={[styles.actionBtn, { borderColor: colors.primary }]}
                  >
                    <Feather name="activity" size={14} color={colors.primary} />
                    <Text style={[styles.actionBtnText, { color: colors.primary }]}>Status</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => handleDelete(prop)}
                    style={[styles.actionBtn, { borderColor: colors.destructive }]}
                  >
                    <Feather name="trash-2" size={14} color={colors.destructive} />
                    <Text style={[styles.actionBtnText, { color: colors.destructive }]}>Delete</Text>
                  </Pressable>
                </View>

                {status === "rented" && (
                  <Pressable
                    onPress={() => router.push(`/property-tenants/${prop.id}` as any)}
                    style={[
                      styles.tenantBtn,
                      { backgroundColor: colors.primaryLight, borderColor: colors.primary },
                    ]}
                  >
                    <Feather name="users" size={14} color={colors.primaryDark} />
                    <Text style={[styles.tenantBtnText, { color: colors.primaryDark }]}>
                      Manage Tenants &amp; Documents
                    </Text>
                    <Feather name="chevron-right" size={14} color={colors.primaryDark} />
                  </Pressable>
                )}
              </View>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 8,
    gap: 10,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { fontSize: 20, fontWeight: "900" },
  sub: { fontSize: 12, marginTop: 1 },
  addBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  addBtnText: { color: "#fff", fontSize: 13, fontWeight: "800" },
  filterRow: {
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 8,
    gap: 8,
    alignItems: "center",
  },
  filterPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1.5,
  },
  filterPillText: { fontSize: 12, fontWeight: "700" },
  filterCount: {
    minWidth: 18,
    height: 18,
    borderRadius: 5,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  filterCountText: { fontSize: 10, fontWeight: "800" },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 14,
    overflow: "hidden",
  },
  cardImagePlaceholder: {
    height: 100,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  statusBadge: {
    position: "absolute",
    top: 10,
    right: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusBadgeText: { fontSize: 11, fontWeight: "800" },
  cardBody: { padding: 14 },
  cardTitle: { fontSize: 15, fontWeight: "800", marginBottom: 6, lineHeight: 20 },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 5, marginBottom: 4 },
  metaText: { fontSize: 12 },
  priceRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 6,
    marginBottom: 12,
  },
  price: { fontSize: 18, fontWeight: "900" },
  priceSuffix: { fontSize: 12, fontWeight: "400" },
  typeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  typeBadgeText: { fontSize: 10, fontWeight: "800", letterSpacing: 0.5 },
  actions: {
    flexDirection: "row",
    gap: 8,
  },
  actionBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1.5,
  },
  actionBtnText: { fontSize: 12, fontWeight: "700" },
  tenantBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1.5,
  },
  tenantBtnText: { flex: 1, fontSize: 12, fontWeight: "700" },
  empty: { alignItems: "center", paddingTop: 80 },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  emptyTitle: { fontSize: 17, fontWeight: "800", marginBottom: 8 },
  emptySub: { fontSize: 13, textAlign: "center", maxWidth: 260, marginBottom: 24, lineHeight: 20 },
  listBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 46,
    paddingHorizontal: 24,
    borderRadius: 12,
  },
  listBtnText: { color: "#fff", fontSize: 14, fontWeight: "800" },
});
