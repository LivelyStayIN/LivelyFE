import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useMemo, useState } from "react";
import {
  FlatList,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import PropertyCard from "@/components/PropertyCard";
import { useApp } from "@/context/AppContext";
import { Property } from "@/data/properties";
import { useColors } from "@/hooks/useColors";

type TabFilter = "all" | "rent" | "sell";

const TABS: { key: TabFilter; label: string; icon: React.ComponentProps<typeof Feather>["name"] }[] = [
  { key: "all",  label: "All",      icon: "layers" },
  { key: "rent", label: "Rent",     icon: "key" },
  { key: "sell", label: "Buy / Sell", icon: "home" },
];

export default function RecentlyViewedScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { recentlyViewed, properties } = useApp();

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;

  const [activeTab, setActiveTab] = useState<TabFilter>("all");

  const viewed = useMemo(
    () =>
      recentlyViewed
        .map((id) => properties.find((p) => p.id === id))
        .filter(Boolean) as Property[],
    [recentlyViewed, properties]
  );

  const filtered = useMemo(() => {
    if (activeTab === "all") return viewed;
    if (activeTab === "rent") return viewed.filter((p) => p.listing_type === "rent");
    return viewed.filter((p) => p.listing_type === "sell");
  }, [viewed, activeTab]);

  const counts = useMemo(
    () => ({
      all: viewed.length,
      rent: viewed.filter((p) => p.listing_type === "rent").length,
      sell: viewed.filter((p) => p.listing_type === "sell").length,
    }),
    [viewed]
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: topPad + 10 }]}>
        <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={12}>
          <Feather name="arrow-left" size={20} color={colors.foreground} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: colors.foreground }]}>Recently Viewed</Text>
          <Text style={[styles.sub, { color: colors.mutedForeground }]}>
            {viewed.length} propert{viewed.length === 1 ? "y" : "ies"}
          </Text>
        </View>
      </View>

      {/* Tabs */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.tabsScroll}
        contentContainerStyle={styles.tabRow}
      >
        {TABS.map((tab) => {
          const active = activeTab === tab.key;
          return (
            <Pressable
              key={tab.key}
              onPress={() => setActiveTab(tab.key)}
              style={[
                styles.tab,
                {
                  backgroundColor: active ? colors.primary : colors.background,
                  borderColor: active ? colors.primary : colors.border,
                },
              ]}
            >
              <Feather
                name={tab.icon}
                size={13}
                color={active ? "#fff" : colors.mutedForeground}
              />
              <Text style={[styles.tabLabel, { color: active ? "#fff" : colors.foreground }]}>
                {tab.label}
              </Text>
              <View
                style={[
                  styles.tabCount,
                  { backgroundColor: active ? "rgba(255,255,255,0.25)" : colors.card },
                ]}
              >
                <Text
                  style={[
                    styles.tabCountText,
                    { color: active ? "#fff" : colors.mutedForeground },
                  ]}
                >
                  {counts[tab.key]}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* List */}
      <FlatList<Property>
        data={filtered}
        keyExtractor={(item) => item.id}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingTop: 8,
          paddingBottom: bottomPad + 20,
        }}
        renderItem={({ item }) => (
          <PropertyCard
            property={item}
            onPress={() => router.push(`/property/${item.id}` as any)}
          />
        )}
        ListEmptyComponent={
          <View style={styles.empty}>
            <View style={[styles.emptyIcon, { backgroundColor: colors.primaryLight }]}>
              <Feather name="clock" size={28} color={colors.primary} />
            </View>
            <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
              {viewed.length === 0 ? "Nothing viewed yet" : `No ${activeTab === "rent" ? "rental" : "sale"} properties`}
            </Text>
            <Text style={[styles.emptySub, { color: colors.mutedForeground }]}>
              {viewed.length === 0
                ? "Properties you view will appear here."
                : "None of your recently viewed properties match this filter."}
            </Text>
            {viewed.length === 0 && (
              <Pressable
                onPress={() => router.push("/(tabs)/search" as any)}
                style={({ pressed }) => [
                  styles.browseBtn,
                  { backgroundColor: colors.primary, opacity: pressed ? 0.9 : 1 },
                ]}
              >
                <Feather name="search" size={14} color="#fff" />
                <Text style={styles.browseBtnText}>Browse Properties</Text>
              </Pressable>
            )}
          </View>
        }
      />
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

  // Tabs
  tabsScroll: {
    flexGrow: 0,
    flexShrink: 0,
  },
  tabRow: {
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 8,
    gap: 8,
    alignItems: "center",
  },
  tab: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1.5,
  },
  tabLabel: { fontSize: 12, fontWeight: "700" },
  tabCount: {
    minWidth: 18,
    height: 18,
    borderRadius: 5,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  tabCountText: { fontSize: 10, fontWeight: "800" },

  // Empty
  empty: { alignItems: "center", paddingTop: 60, paddingHorizontal: 30 },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  emptyTitle: { fontSize: 17, fontWeight: "800", marginBottom: 8 },
  emptySub: { fontSize: 13, textAlign: "center", maxWidth: 260, lineHeight: 20, marginBottom: 24 },
  browseBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 20,
    height: 44,
    borderRadius: 12,
  },
  browseBtnText: { color: "#fff", fontSize: 14, fontWeight: "800" },
});
