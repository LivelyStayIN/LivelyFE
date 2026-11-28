import { Feather } from "@expo/vector-icons";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  FlatList,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import FilterModal, { FilterState } from "@/components/FilterModal";
import PropertyCard from "@/components/PropertyCard";
import { useApp } from "@/context/AppContext";
import { CITIES, BHK_OPTIONS, Property } from "@/data/properties";
import { useColors } from "@/hooks/useColors";

type SearchFeedItem =
  | { type: "properties"; key: string; properties: Property[] }
  | { type: "advertisement"; key: string };

export default function SearchScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { properties, propertiesLoading, propertiesError, isPropertyBoostActive } = useApp();
  const { type: typeParam } = useLocalSearchParams<{ type?: string }>();

  const [type, setType] = useState<"rent" | "sell">(
    typeParam === "sell" ? "sell" : "rent"
  );
  const [query, setQuery] = useState("");
  const [selectedCities, setSelectedCities] = useState<string[]>([]);
  const [selectedBhks, setSelectedBhks] = useState<number[]>([]);
  const [showFilter, setShowFilter] = useState(false);
  const [searchVisible, setSearchVisible] = useState(false);
  const [viewMode, setViewMode] = useState<"list" | "grid">("grid");
  const [currentTime, setCurrentTime] = useState(() => Date.now());
  const searchAnim = useRef(new Animated.Value(0)).current;
  const searchInputRef = useRef<TextInput>(null);
  const resultsListRef = useRef<FlatList<SearchFeedItem> | null>(null);
  const resultsScrollOffset = useRef(0);
  const pendingScrollRestoreOffset = useRef(0);
  const restoreResultsScroll = useRef(false);
  const [filters, setFilters] = useState<FilterState>({
    minPrice: 0,
    maxPrice: typeParam === "sell" ? 100000000 : 300000,
    minArea: 0,
    furnishing: "Any",
    sort: "newest",
  });

  useFocusEffect(
    useCallback(() => {
    if (typeParam !== "rent" && typeParam !== "sell") return;
    setType(typeParam);
    setFilters((current) => ({
      ...current,
      minPrice: 0,
      maxPrice: typeParam === "rent" ? 300000 : 100000000,
    }));
    }, [typeParam])
  );

  useFocusEffect(
    useCallback(() => {
      setCurrentTime(Date.now());
      const timer = setInterval(() => setCurrentTime(Date.now()), 60_000);
      return () => clearInterval(timer);
    }, [])
  );

  const filtered = useMemo(() => {
    let list = properties.filter((p) => p.listing_type === type);
    if (query.trim()) {
      const q = query.toLowerCase();
      list = list.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.city.toLowerCase().includes(q) ||
          p.locality.toLowerCase().includes(q)
      );
    }
    if (selectedCities.length > 0)
      list = list.filter((p) => selectedCities.includes(p.city));
    if (selectedBhks.length > 0)
      list = list.filter((p) => selectedBhks.includes(p.bhk));
    list = list.filter((p) => p.price >= filters.minPrice && p.price <= filters.maxPrice);
    if (filters.furnishing !== "Any")
      list = list.filter((p) => p.furnishing === filters.furnishing);
    return [...list].sort((a, b) => {
      const boostPriority =
        Number(isPropertyBoostActive(b.id, currentTime)) -
        Number(isPropertyBoostActive(a.id, currentTime));
      if (boostPriority !== 0) return boostPriority;
      if (filters.sort === "price_asc") return a.price - b.price;
      if (filters.sort === "price_desc") return b.price - a.price;
      return 0;
    });
  }, [properties, type, query, selectedCities, selectedBhks, filters, isPropertyBoostActive, currentTime]);

  const activeFilterCount = [
    filters.furnishing !== "Any",
    filters.sort !== "newest",
    filters.minPrice > 0 || filters.maxPrice < (type === "rent" ? 300000 : 100000000),
  ].filter(Boolean).length;

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const tabBarHeight = Platform.OS === "web" ? 84 : 60 + insets.bottom;

  const toggleSearch = useCallback(() => {
    setSearchVisible((prev) => {
      const toVisible = !prev;
      Animated.timing(searchAnim, {
        toValue: toVisible ? 1 : 0,
        duration: 200,
        useNativeDriver: false,
      }).start(() => {
        if (toVisible) searchInputRef.current?.focus();
        else setQuery("");
      });
      return toVisible;
    });
  }, [searchAnim]);

  const toggleCity = useCallback(
    (c: string) =>
      setSelectedCities((prev) =>
        prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]
      ),
    []
  );

  const toggleBhk = useCallback(
    (b: number) =>
      setSelectedBhks((prev) =>
        prev.includes(b) ? prev.filter((x) => x !== b) : [...prev, b]
      ),
    []
  );

  const clearCityBhk = useCallback(() => {
    setSelectedCities([]);
    setSelectedBhks([]);
  }, []);

  const openFilter = useCallback(() => setShowFilter(true), []);
  const closeFilter = useCallback(() => setShowFilter(false), []);
  const clearQuery = useCallback(() => setQuery(""), []);

  useEffect(() => {
    if (!restoreResultsScroll.current) return;

    const frame = requestAnimationFrame(() => {
      resultsListRef.current?.scrollToOffset({
        offset: pendingScrollRestoreOffset.current,
        animated: false,
      });
      restoreResultsScroll.current = false;
    });

    return () => cancelAnimationFrame(frame);
  }, [viewMode]);

  const searchBarHeight = searchAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 56],
  });
  const searchOpacity = searchAnim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0, 0, 1],
  });

  const feedItems = useMemo(() => {
    const rows: SearchFeedItem[] = [];
    const columnsPerRow = viewMode === "grid" ? 2 : 1;

    for (let index = 0; index < filtered.length; index += columnsPerRow) {
      const rowProperties = filtered.slice(index, index + columnsPerRow);
      rows.push({
        type: "properties",
        key: `properties-${rowProperties[0]?.id ?? index}`,
        properties: rowProperties,
      });

      const displayedCount = rowProperties.length;
      if ((index + displayedCount) % 4 === 0) {
        rows.push({
          type: "advertisement",
          key: `advertisement-after-${index + displayedCount}`,
        });
      }
    }

    return rows;
  }, [filtered, viewMode]);

  const keyExtractor = useCallback((item: SearchFeedItem) => item.key, []);
  const renderItem = useCallback(
    ({ item }: { item: SearchFeedItem }) => {
      if (item.type === "advertisement") {
        return (
          <View style={viewMode === "grid" ? styles.adBannerGridRow : styles.adBannerListRow}>
            <AdvertisementBanner />
          </View>
        );
      }

      return (
        <View style={viewMode === "grid" ? styles.gridPropertyRow : styles.listPropertyRow}>
          {item.properties.map((property) => (
            <View
              key={property.id}
              style={viewMode === "grid" ? styles.gridCardWrapper : styles.cardWrapper}
            >
              <PropertyCard property={property} variant={viewMode} />
            </View>
          ))}
        </View>
      );
    },
    [viewMode]
  );

  // ── Pill rows in ListHeaderComponent — scroll away with content ──
  const renderHeader = useCallback(() => (
    <View>
      {/* City pills (multi-select) */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.pillsRow}
      >
        <Pressable
          onPress={() => setSelectedCities([])}
          style={[styles.pill, {
            backgroundColor: selectedCities.length === 0 ? colors.primary : colors.background,
            borderColor: selectedCities.length === 0 ? colors.primary : colors.border,
          }]}
        >
          <Text style={[styles.pillText, { color: selectedCities.length === 0 ? "#fff" : colors.mutedForeground }]}>
            All Cities
          </Text>
        </Pressable>
        {CITIES.map((c) => {
          const active = selectedCities.includes(c);
          return (
            <Pressable
              key={c}
              onPress={() => toggleCity(c)}
              style={[styles.pill, {
                backgroundColor: active ? colors.primary : colors.background,
                borderColor: active ? colors.primary : colors.border,
              }]}
            >
              {active && <Feather name="check" size={10} color="#fff" style={{ marginRight: 2 }} />}
              <Text style={[styles.pillText, { color: active ? "#fff" : colors.mutedForeground }]}>{c}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* BHK pills (multi-select) */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[styles.pillsRow, { marginBottom: 14 }]}
      >
        <Pressable
          onPress={() => setSelectedBhks([])}
          style={[styles.pill, {
            backgroundColor: selectedBhks.length === 0 ? colors.primary : colors.background,
            borderColor: selectedBhks.length === 0 ? colors.primary : colors.border,
          }]}
        >
          <Text style={[styles.pillText, { color: selectedBhks.length === 0 ? "#fff" : colors.mutedForeground }]}>
            Any BHK
          </Text>
        </Pressable>
        {BHK_OPTIONS.map((b) => {
          const active = selectedBhks.includes(b);
          return (
            <Pressable
              key={b}
              onPress={() => toggleBhk(b)}
              style={[styles.pill, {
                backgroundColor: active ? colors.primary : colors.background,
                borderColor: active ? colors.primary : colors.border,
              }]}
            >
              {active && <Feather name="check" size={10} color="#fff" style={{ marginRight: 2 }} />}
              <Text style={[styles.pillText, { color: active ? "#fff" : colors.mutedForeground }]}>{b} BHK</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  ), [selectedCities, selectedBhks, toggleCity, toggleBhk, colors]);

  const renderEmpty = useCallback(
    () => (
      <View style={styles.empty}>
        <Feather name="search" size={48} color={colors.mutedForeground} />
        <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
          {propertiesError ? "Could not load properties" : propertiesLoading ? "Loading properties..." : "No properties found"}
        </Text>
        <Text style={[styles.emptySub, { color: colors.mutedForeground }]}>
          {propertiesError ?? (propertiesLoading ? "Please wait a moment." : "Try adjusting your filters or search query")}
        </Text>
      </View>
    ),
    [colors, propertiesError, propertiesLoading]
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>

      {/* ── Fixed header: title + search bar + toggle ── */}
      <View style={[styles.fixedHeader, { paddingTop: topPad + 10, backgroundColor: colors.background }]}>
        {/* Title row */}
        <View style={styles.titleRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { color: colors.foreground }]}>
              Flats for{" "}
              <Text style={{ color: colors.primary }}>
                {type === "rent" ? "Rent" : "Sale"}
              </Text>
            </Text>
            <Text style={[styles.countLabel, { color: colors.mutedForeground }]}>
              {filtered.length} {filtered.length === 1 ? "property" : "properties"}
            </Text>
          </View>

          <View style={styles.titleActions}>
            <Pressable
              onPress={() => {
                pendingScrollRestoreOffset.current = resultsScrollOffset.current;
                restoreResultsScroll.current = true;
                setViewMode((current) => current === "list" ? "grid" : "list");
              }}
              style={[styles.iconBtn, {
                backgroundColor: colors.card,
                borderColor: colors.border,
              }]}
              accessibilityRole="button"
              accessibilityLabel={viewMode === "list" ? "Switch to grid view" : "Switch to list view"}
              testID="toggle-property-view"
              hitSlop={6}
            >
              <Feather
                name={viewMode === "list" ? "grid" : "list"}
                size={16}
                color={colors.foreground}
              />
            </Pressable>

            <Pressable
              onPress={toggleSearch}
              style={[styles.iconBtn, {
                backgroundColor: searchVisible ? colors.primaryLight : colors.card,
                borderColor: searchVisible ? colors.primary : colors.border,
              }]}
              hitSlop={6}
            >
              <Feather
                name={searchVisible ? "x" : "search"}
                size={16}
                color={searchVisible ? colors.primary : colors.foreground}
              />
            </Pressable>

            <Pressable
              onPress={openFilter}
              style={[styles.filterInlineBtn, {
                borderColor: activeFilterCount > 0 ? colors.primary : colors.border,
                backgroundColor: activeFilterCount > 0 ? colors.primaryLight : colors.card,
              }]}
              hitSlop={6}
            >
              <Feather name="sliders" size={15} color={activeFilterCount > 0 ? colors.primary : colors.foreground} />
              <Text style={[styles.filterInlineText, { color: activeFilterCount > 0 ? colors.primary : colors.foreground }]}>
                Filters
              </Text>
              {activeFilterCount > 0 && (
                <View style={[styles.filterBadge, { backgroundColor: colors.primary }]}>
                  <Text style={styles.filterBadgeText}>{activeFilterCount}</Text>
                </View>
              )}
            </Pressable>
          </View>
        </View>

        {/* Collapsible search bar */}
        <Animated.View style={{ height: searchBarHeight, opacity: searchOpacity, overflow: "hidden", paddingHorizontal: 20, marginBottom: 0 }}>
          <View style={[styles.searchBar, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Feather name="search" size={16} color={colors.mutedForeground} />
            <TextInput
              ref={searchInputRef}
              style={[styles.searchInput, { color: colors.foreground }]}
              placeholder="Search city, locality..."
              placeholderTextColor={colors.mutedForeground}
              value={query}
              onChangeText={setQuery}
              returnKeyType="search"
            />
            {query.length > 0 && (
              <Pressable onPress={clearQuery} hitSlop={8}>
                <Feather name="x" size={15} color={colors.mutedForeground} />
              </Pressable>
            )}
          </View>
        </Animated.View>

        {/* Rent / Buy toggle */}
        <View style={[styles.toggle, { backgroundColor: colors.muted }]}>
          {(["rent", "sell"] as const).map((t) => (
            <Pressable
              key={t}
              onPress={() => {
                setType(t);
                setFilters((f) => ({
                  ...f,
                  minPrice: 0,
                  maxPrice: t === "rent" ? 300000 : 100000000,
                }));
              }}
              style={[
                styles.toggleBtn,
                type === t && {
                  backgroundColor: colors.background,
                  shadowColor: "#000",
                  shadowOpacity: 0.1,
                  shadowRadius: 4,
                  shadowOffset: { width: 0, height: 1 },
                  elevation: 2,
                },
              ]}
            >
              <Text style={[styles.toggleText, { color: type === t ? colors.foreground : colors.mutedForeground }]}>
                {t === "rent" ? "Rent" : "Buy"}
              </Text>
            </Pressable>
          ))}
        </View>

        {/* Active filter chips — only visible when something is selected */}
        {(selectedCities.length > 0 || selectedBhks.length > 0) && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.activeChipsRow}
          >
            {selectedCities.map((c) => (
              <Pressable
                key={c}
                onPress={() => toggleCity(c)}
                style={[styles.activeChip, { backgroundColor: colors.primaryLight, borderColor: colors.primary }]}
              >
                <Text style={[styles.activeChipText, { color: colors.primary }]}>{c}</Text>
                <Feather name="x" size={11} color={colors.primary} style={{ marginLeft: 3 }} />
              </Pressable>
            ))}
            {selectedBhks.map((b) => (
              <Pressable
                key={b}
                onPress={() => toggleBhk(b)}
                style={[styles.activeChip, { backgroundColor: colors.primaryLight, borderColor: colors.primary }]}
              >
                <Text style={[styles.activeChipText, { color: colors.primary }]}>{b} BHK</Text>
                <Feather name="x" size={11} color={colors.primary} style={{ marginLeft: 3 }} />
              </Pressable>
            ))}
            <Pressable
              onPress={clearCityBhk}
              style={[styles.activeChip, { backgroundColor: colors.muted, borderColor: colors.border }]}
            >
              <Text style={[styles.activeChipText, { color: colors.mutedForeground }]}>Clear all</Text>
            </Pressable>
          </ScrollView>
        )}
      </View>

      {/* ── Scrollable property results ── */}
      <FlatList<SearchFeedItem>
        key={viewMode}
        ref={resultsListRef}
        data={feedItems}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        numColumns={1}
        onScroll={(event) => {
          resultsScrollOffset.current = event.nativeEvent.contentOffset.y;
        }}
        scrollEventThrottle={16}
        ListHeaderComponent={renderHeader}
        ListEmptyComponent={renderEmpty}
        contentContainerStyle={[
          styles.listContent,
          viewMode === "grid" && styles.gridListContent,
          { paddingBottom: tabBarHeight + 20 },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        removeClippedSubviews
        maxToRenderPerBatch={8}
        windowSize={10}
        initialNumToRender={5}
      />

      <FilterModal
        visible={showFilter}
        onClose={closeFilter}
        onApply={setFilters}
        initial={filters}
        type={type}
      />
    </View>
  );
}

function AdvertisementBanner() {
  const colors = useColors();
  const router = useRouter();

  return (
    <View
      style={[
        styles.adBanner,
        { backgroundColor: colors.card, borderColor: colors.border },
      ]}
    >
      <View style={[styles.adIcon, { backgroundColor: colors.primaryLight }]}>
        <Feather name="home" size={18} color={colors.primary} />
      </View>
      <View style={styles.adCopy}>
        <Text style={[styles.adLabel, { color: colors.primary }]}>ADVERTISEMENT</Text>
        <Text style={[styles.adTitle, { color: colors.foreground }]}>
          Looking for a room instead?
        </Text>
        <Text style={[styles.adDescription, { color: colors.mutedForeground }]}>
          Explore PG stays for your next move.
        </Text>
      </View>
      <Pressable
        onPress={() => router.push("/search-pg" as any)}
        accessibilityRole="button"
        accessibilityLabel="Advertisement: browse PG stays"
        testID="search-ad-browse-pgs"
        style={[styles.adAction, { backgroundColor: colors.primaryLight }]}
      >
        <Text style={[styles.adActionText, { color: colors.primary }]}>Explore</Text>
        <Feather name="chevron-right" size={14} color={colors.primary} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },

  fixedHeader: {
    paddingBottom: 4,
  },

  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingBottom: 4,
    gap: 10,
  },
  title: { fontSize: 22, fontWeight: "800", marginBottom: 2 },
  countLabel: { fontSize: 12 },

  titleActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexShrink: 0,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  filterInlineBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    height: 36,
    borderRadius: 10,
    borderWidth: 1.5,
  },
  filterInlineText: { fontSize: 13, fontWeight: "700" },
  filterBadge: {
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  filterBadgeText: { color: "#fff", fontSize: 10, fontWeight: "800" },

  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    gap: 8,
    height: 44,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    height: 44,
  },

  toggle: {
    flexDirection: "row",
    marginHorizontal: 20,
    borderRadius: 10,
    padding: 3,
    marginBottom: 4,
  },
  toggleBtn: {
    flex: 1,
    height: 34,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  toggleText: { fontSize: 13, fontWeight: "700" },

  pillsRow: {
    paddingHorizontal: 20,
    gap: 6,
    marginBottom: 10,
    flexDirection: "row",
    alignItems: "center",
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 99,
    borderWidth: 1.5,
  },
  pillText: { fontSize: 12, fontWeight: "700" },

  activeChipsRow: {
    paddingHorizontal: 20,
    gap: 6,
    paddingTop: 8,
    paddingBottom: 6,
    flexDirection: "row",
    alignItems: "center",
  },
  activeChip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 99,
    borderWidth: 1.5,
  },
  activeChipText: { fontSize: 11, fontWeight: "700" },

  listContent: {},
  cardWrapper: { paddingHorizontal: 20 },
  gridListContent: { paddingHorizontal: 14 },
  gridCardWrapper: { flex: 1, paddingHorizontal: 5 },
  listPropertyRow: {},
  gridPropertyRow: { flexDirection: "row" },
  adBannerListRow: { paddingHorizontal: 20, marginBottom: 12 },
  adBannerGridRow: { marginBottom: 12 },
  adBanner: {
    minHeight: 82,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  adIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  adCopy: { flex: 1 },
  adLabel: { fontSize: 9, fontWeight: "900", letterSpacing: 0.6 },
  adTitle: { fontSize: 12, fontWeight: "800", marginTop: 2 },
  adDescription: { fontSize: 10, marginTop: 2 },
  adAction: {
    height: 32,
    borderRadius: 9,
    paddingHorizontal: 9,
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  adActionText: { fontSize: 11, fontWeight: "800" },
  empty: { alignItems: "center", paddingVertical: 60, paddingHorizontal: 30 },
  emptyTitle: { fontSize: 18, fontWeight: "700", marginTop: 16, marginBottom: 8 },
  emptySub: { fontSize: 14, textAlign: "center" },
});
