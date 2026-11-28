import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useMemo, useState } from "react";
import {
  FlatList,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useApp } from "@/context/AppContext";
import { useColors } from "@/hooks/useColors";
import {
  BUDGET_RANGES,
  GenderType,
  PG_CITIES,
  PGListing,
  ROOM_TYPES,
  RoomType,
} from "@/data/pgListings";

const GENDER_OPTIONS: { label: string; value: GenderType | "all" }[] = [
  { label: "All", value: "all" },
  { label: "Boys", value: "boys" },
  { label: "Girls", value: "girls" },
  { label: "Unisex", value: "unisex" },
];

export default function SearchPGScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const {
    pgListings,
    pgListingsLoading,
    pgListingsError,
    isPGFavorite,
    togglePGFavorite,
  } = useApp();

  const [query, setQuery] = useState("");
  const [selectedCity, setSelectedCity] = useState<string | null>(null);
  const [selectedRoom, setSelectedRoom] = useState<RoomType | null>(null);
  const [selectedGender, setSelectedGender] = useState<GenderType | "all">("all");
  const [selectedBudget, setSelectedBudget] = useState<number | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [draftCity, setDraftCity] = useState<string | null>(null);
  const [draftRoom, setDraftRoom] = useState<RoomType | null>(null);
  const [draftGender, setDraftGender] = useState<GenderType | "all">("all");
  const [draftBudget, setDraftBudget] = useState<number | null>(null);

  const topPad = Platform.OS === "web" ? 67 : insets.top;

  const filtered = useMemo(() => {
    let list = pgListings;
    if (query.trim()) {
      const searchTerms = query
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean);

      list = list.filter((p) => {
        const searchableText = [
          p.name,
          p.city,
          p.locality,
          p.owner_name,
          p.roomType,
          p.gender,
          ...p.amenities,
        ]
          .join(" ")
          .toLowerCase();

        return searchTerms.every((term) => searchableText.includes(term));
      });
    }
    if (selectedCity) list = list.filter((p) => p.city === selectedCity);
    if (selectedRoom) list = list.filter((p) => p.roomType === selectedRoom);
    if (selectedGender !== "all") list = list.filter((p) => p.gender === selectedGender);
    if (selectedBudget !== null) {
      if (selectedBudget === 999999) {
        list = list.filter((p) => p.price > 20000);
      } else {
        const range = BUDGET_RANGES.find((b) => b.max === selectedBudget);
        if (range) {
          const idx = BUDGET_RANGES.indexOf(range);
          const min = idx === 0 ? 0 : BUDGET_RANGES[idx - 1].max;
          list = list.filter((p) => p.price > min && p.price <= selectedBudget);
        }
      }
    }
    return list;
  }, [pgListings, query, selectedCity, selectedRoom, selectedGender, selectedBudget]);

  const activeFilterCount = [selectedCity, selectedRoom, selectedBudget, selectedGender !== "all"]
    .filter(Boolean).length;

  const openFilters = () => {
    setDraftCity(selectedCity);
    setDraftRoom(selectedRoom);
    setDraftGender(selectedGender);
    setDraftBudget(selectedBudget);
    setShowFilters(true);
  };

  const applyFilters = () => {
    setSelectedCity(draftCity);
    setSelectedRoom(draftRoom);
    setSelectedGender(draftGender);
    setSelectedBudget(draftBudget);
    setShowFilters(false);
  };

  const resetFilters = () => {
    setDraftCity(null);
    setDraftRoom(null);
    setDraftGender("all");
    setDraftBudget(null);
    setSelectedCity(null);
    setSelectedRoom(null);
    setSelectedGender("all");
    setSelectedBudget(null);
    setShowFilters(false);
  };

  const renderHeader = () => (
    <View style={[styles.stickyHeader, { backgroundColor: colors.background }]}>
      {/* ── Title row: back + heading + List PG button ── */}
      <View style={[styles.header, { paddingTop: topPad + 10 }]}>
        <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={8}>
          <Feather name="arrow-left" size={22} color={colors.foreground} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: colors.foreground }]}>
            Search <Text style={{ color: colors.primary }}>PG</Text>
          </Text>
          <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
            {pgListingsError
              ? "PG listings unavailable"
              : pgListingsLoading
                ? "Loading PG listings..."
                : `${filtered.length} paying guest rooms found`}
          </Text>
        </View>
        <Pressable
          onPress={() => router.push("/list-pg" as any)}
          style={[styles.listPGBtn, { backgroundColor: colors.primaryLight, borderColor: colors.primary }]}
          hitSlop={4}
        >
          <Feather name="plus" size={13} color={colors.primary} />
          <Text style={[styles.listPGBtnText, { color: colors.primary }]}>List PG</Text>
        </Pressable>
      </View>

      {/* ── Search bar ── */}
      <View style={[styles.searchBar, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Feather name="search" size={18} color={colors.mutedForeground} />
        <TextInput
          style={[styles.searchInput, { color: colors.foreground }]}
          placeholder="Search by name, city or area..."
          placeholderTextColor={colors.mutedForeground}
          value={query}
          onChangeText={setQuery}
          returnKeyType="search"
        />
        {query.length > 0 && (
          <Pressable onPress={() => setQuery("")} hitSlop={8}>
            <Feather name="x" size={16} color={colors.mutedForeground} />
          </Pressable>
        )}
        <Pressable
          onPress={openFilters}
          style={[
            styles.filterButton,
            {
              backgroundColor: colors.background,
              borderColor: colors.border,
            },
          ]}
          hitSlop={4}
          accessibilityRole="button"
          accessibilityLabel={showFilters ? "Hide filters" : "Show filters"}
        >
          <Feather
            name="sliders"
            size={16}
            color={colors.mutedForeground}
          />
          {activeFilterCount > 0 && (
            <View style={[styles.filterCount, { backgroundColor: colors.primary }]}>
              <Text style={styles.filterCountText}>{activeFilterCount}</Text>
            </View>
          )}
        </Pressable>
      </View>

      <Modal
        visible={showFilters}
        transparent
        animationType="slide"
        onRequestClose={() => setShowFilters(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.card }]}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={[styles.modalTitle, { color: colors.foreground }]}>Filter PGs</Text>
                <Text style={[styles.modalSubtitle, { color: colors.mutedForeground }]}>
                  Choose your preferences
                </Text>
              </View>
              <Pressable onPress={() => setShowFilters(false)} hitSlop={10}>
                <Feather name="x" size={20} color={colors.mutedForeground} />
              </Pressable>
            </View>

      {/* ── Filters block (clumped together) ── */}
      <View style={[styles.filtersBlock, styles.modalFiltersBlock, { backgroundColor: colors.card, borderColor: colors.border }]}>
        {/* City */}
        <View style={styles.filterRow}>
          <Text style={[styles.filterLabel, { color: colors.mutedForeground }]}>City</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillsRow}>
            <Pressable
               onPress={() => setDraftCity(null)}
               style={[styles.pill, { backgroundColor: !draftCity ? colors.primary : colors.background, borderColor: !draftCity ? colors.primary : colors.border }]}
            >
               <Text style={[styles.pillText, { color: !draftCity ? "#fff" : colors.mutedForeground }]}>All</Text>
            </Pressable>
            {PG_CITIES.map((c) => (
              <Pressable
                key={c}
                 onPress={() => setDraftCity(draftCity === c ? null : c)}
                 style={[styles.pill, { backgroundColor: draftCity === c ? colors.primary : colors.background, borderColor: draftCity === c ? colors.primary : colors.border }]}
              >
                 <Text style={[styles.pillText, { color: draftCity === c ? "#fff" : colors.mutedForeground }]}>{c}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>

        <View style={[styles.filterDivider, { backgroundColor: colors.border }]} />

        {/* Room type */}
        <View style={styles.filterRow}>
          <Text style={[styles.filterLabel, { color: colors.mutedForeground }]}>Room</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillsRow}>
            <Pressable
               onPress={() => setDraftRoom(null)}
               style={[styles.pill, { backgroundColor: !draftRoom ? colors.primary : colors.background, borderColor: !draftRoom ? colors.primary : colors.border }]}
            >
               <Text style={[styles.pillText, { color: !draftRoom ? "#fff" : colors.mutedForeground }]}>Any</Text>
            </Pressable>
            {ROOM_TYPES.map((r) => (
              <Pressable
                key={r.value}
                 onPress={() => setDraftRoom(draftRoom === r.value ? null : r.value)}
                 style={[styles.pill, { backgroundColor: draftRoom === r.value ? colors.primary : colors.background, borderColor: draftRoom === r.value ? colors.primary : colors.border }]}
              >
                 <Text style={[styles.pillText, { color: draftRoom === r.value ? "#fff" : colors.mutedForeground }]}>{r.label}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>

        <View style={[styles.filterDivider, { backgroundColor: colors.border }]} />

        {/* Budget */}
        <View style={styles.filterRow}>
          <Text style={[styles.filterLabel, { color: colors.mutedForeground }]}>Budget</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillsRow}>
            <Pressable
               onPress={() => setDraftBudget(null)}
               style={[styles.pill, { backgroundColor: draftBudget === null ? colors.primary : colors.background, borderColor: draftBudget === null ? colors.primary : colors.border }]}
            >
               <Text style={[styles.pillText, { color: draftBudget === null ? "#fff" : colors.mutedForeground }]}>Any</Text>
            </Pressable>
            {BUDGET_RANGES.map((b) => (
              <Pressable
                key={b.max}
                 onPress={() => setDraftBudget(draftBudget === b.max ? null : b.max)}
                 style={[styles.pill, { backgroundColor: draftBudget === b.max ? colors.primary : colors.background, borderColor: draftBudget === b.max ? colors.primary : colors.border }]}
              >
                 <Text style={[styles.pillText, { color: draftBudget === b.max ? "#fff" : colors.mutedForeground }]}>{b.label}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>

        <View style={[styles.filterDivider, { backgroundColor: colors.border }]} />

        {/* For */}
        <View style={styles.filterRow}>
          <Text style={[styles.filterLabel, { color: colors.mutedForeground }]}>For</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillsRow}>
            {GENDER_OPTIONS.map((g) => (
              <Pressable
                key={g.value}
               onPress={() => setDraftGender(g.value)}
               style={[styles.pill, { backgroundColor: draftGender === g.value ? colors.primary : colors.background, borderColor: draftGender === g.value ? colors.primary : colors.border }]}
              >
               <Text style={[styles.pillText, { color: draftGender === g.value ? "#fff" : colors.mutedForeground }]}>{g.label}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </View>
            <View style={styles.modalActions}>
              <Pressable
                onPress={resetFilters}
                style={[styles.resetButton, { borderColor: colors.border }]}
              >
                <Text style={[styles.resetButtonText, { color: colors.foreground }]}>Reset</Text>
              </Pressable>
              <Pressable
                onPress={applyFilters}
                style={[styles.applyButton, { backgroundColor: colors.primary }]}
              >
                <Text style={styles.applyButtonText}>Apply Filters</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );

  const renderItem = ({ item }: { item: PGListing }) => (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.cardImageWrap}>
        <Pressable
          onPress={() => router.push(`/pg/${item.id}` as any)}
          style={styles.imagePressable}
          accessibilityRole="button"
          accessibilityLabel={`Open ${item.name} listing`}
        >
          <Image
            source={{ uri: item.image }}
            style={styles.cardImage}
            resizeMode="cover"
            accessibilityLabel={`${item.name} photo`}
          />
        </Pressable>
        <Pressable
          onPress={(event) => {
            event.stopPropagation();
            void togglePGFavorite(item.id);
          }}
          style={[styles.favoriteButton, { backgroundColor: "rgba(255,255,255,0.94)" }]}
          accessibilityRole="button"
          accessibilityState={{ selected: isPGFavorite(item.id) }}
          accessibilityLabel={
            isPGFavorite(item.id) ? "Remove PG from saved properties" : "Save PG property"
          }
          testID={`save-pg-${item.id}`}
          hitSlop={6}
        >
          <Feather
            name="heart"
            size={17}
            color={isPGFavorite(item.id) ? colors.primary : colors.foreground}
          />
        </Pressable>
        {!item.available && (
          <View style={styles.unavailableBadge}>
            <Text style={styles.unavailableBadgeText}>Full</Text>
          </View>
        )}
        <View style={[styles.priceBadge, { backgroundColor: colors.primary }]}>
          <Text style={styles.priceBadgeText}>
            {"\u20B9"}{item.price.toLocaleString("en-IN")}/mo
          </Text>
        </View>
      </View>

      <View style={styles.cardBody}>
        <Pressable
          onPress={() => router.push(`/pg/${item.id}` as any)}
          accessibilityRole="button"
          accessibilityLabel={`Open ${item.name} details`}
        >
          <View style={styles.cardTop}>
            <Text style={[styles.cardName, { color: colors.foreground }]} numberOfLines={1}>
              {item.name}
            </Text>
            <View style={[styles.genderBadge, {
              backgroundColor:
                item.gender === "girls" ? "#FFF0F3" :
                item.gender === "boys" ? "#EFF6FF" : colors.primaryLight,
            }]}>
              <Text style={[styles.genderText, {
                color:
                  item.gender === "girls" ? "#E11D48" :
                  item.gender === "boys" ? "#1D4ED8" : colors.primaryDark,
              }]}>
                {item.gender.charAt(0).toUpperCase() + item.gender.slice(1)}
              </Text>
            </View>
          </View>

          <View style={styles.locRow}>
            <Feather name="map-pin" size={12} color={colors.mutedForeground} />
            <Text style={[styles.locText, { color: colors.mutedForeground }]}>
              {item.locality}, {item.city}
            </Text>
          </View>

          <View style={styles.roomRow}>
            <View style={[styles.roomBadge, { backgroundColor: colors.primaryLight }]}>
              <Feather name="users" size={11} color={colors.primaryDark} />
              <Text style={[styles.roomText, { color: colors.primaryDark }]}>
                {item.roomType.charAt(0).toUpperCase() + item.roomType.slice(1)} Sharing
              </Text>
            </View>
          </View>
        </Pressable>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.amenitiesScroll}>
          {item.amenities.map((a) => (
            <View key={a} style={[styles.amenityChip, { borderColor: colors.border }]}>
              <Text style={[styles.amenityText, { color: colors.mutedForeground }]}>{a}</Text>
            </View>
          ))}
        </ScrollView>

        <View style={styles.cardFooter}>
          <View style={styles.ownerRow}>
            <Feather name="user" size={12} color={colors.mutedForeground} />
            <Text style={[styles.ownerText, { color: colors.mutedForeground }]}>{item.owner_name}</Text>
          </View>
          <Pressable
            onPress={() => router.push(`/pg/${item.id}` as any)}
            style={[styles.contactBtn, { backgroundColor: item.available ? colors.primary : colors.muted }]}
            accessibilityRole="button"
            accessibilityLabel={`View contact options for ${item.name}`}
          >
            <Feather name="phone" size={12} color={item.available ? "#fff" : colors.mutedForeground} />
            <Text style={[styles.contactBtnText, { color: item.available ? "#fff" : colors.mutedForeground }]}>
              {item.available ? "Contact" : "Full"}
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );

  const renderEmpty = () => (
    <View style={styles.empty}>
      <Feather name="search" size={48} color={colors.mutedForeground} />
      <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
        {pgListingsError ? "Could not load PG listings" : pgListingsLoading ? "Loading PG listings..." : "No PGs found"}
      </Text>
      <Text style={[styles.emptySub, { color: colors.mutedForeground }]}>
        {pgListingsError ?? (pgListingsLoading ? "Please wait a moment." : "Try changing filters or searching a different area")}
      </Text>
    </View>
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <FlatList<PGListing>
        data={filtered}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
         ListHeaderComponent={renderHeader()}
         stickyHeaderIndices={[0]}
        ListEmptyComponent={renderEmpty}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  list: { paddingBottom: 40 },
  stickyHeader: {
    zIndex: 10,
    elevation: 10,
  },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 14,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  backBtn: {
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  title: { fontSize: 24, fontWeight: "900" },
  subtitle: { fontSize: 12, marginTop: 2 },
  searchBar: {
    marginHorizontal: 20,
    marginBottom: 16,
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    gap: 8,
  },
  filterButton: {
    width: 38,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  filterCount: {
    position: "absolute",
    top: -5,
    right: -5,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 3,
  },
  filterCountText: { color: "#fff", fontSize: 9, fontWeight: "800" },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.38)",
    justifyContent: "flex-end",
  },
  modalCard: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 18,
    paddingHorizontal: 16,
    paddingBottom: Platform.OS === "web" ? 20 : 28,
    maxHeight: "86%",
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    paddingHorizontal: 4,
    marginBottom: 14,
  },
  modalTitle: { fontSize: 20, fontWeight: "900" },
  modalSubtitle: { fontSize: 12, marginTop: 3 },
  modalFiltersBlock: {
    marginHorizontal: 0,
    marginBottom: 16,
  },
  modalActions: {
    flexDirection: "row",
    gap: 10,
  },
  resetButton: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  resetButtonText: { fontSize: 14, fontWeight: "800" },
  applyButton: {
    flex: 1.5,
    height: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  applyButtonText: { color: "#fff", fontSize: 14, fontWeight: "800" },
  searchInput: {
    flex: 1,
    height: 44,
    fontSize: 14,
  },
  listPGBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1.5,
    flexShrink: 0,
  },
  listPGBtnText: { fontSize: 12, fontWeight: "800" },

  filtersBlock: {
    marginHorizontal: 20,
    marginBottom: 14,
    borderRadius: 14,
    borderWidth: 1,
    overflow: "hidden",
  },
  filterRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
  },
  filterLabel: {
    fontSize: 11,
    fontWeight: "700",
    width: 52,
    paddingLeft: 12,
    flexShrink: 0,
    color: "#888",
  },
  filterDivider: {
    height: StyleSheet.hairlineWidth,
    marginHorizontal: 12,
  },
  pillsRow: {
    paddingHorizontal: 8,
    gap: 6,
    flexDirection: "row",
    alignItems: "center",
  },
  pill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 99,
    borderWidth: 1.5,
  },
  pillText: { fontSize: 12, fontWeight: "700" },
  card: {
    marginHorizontal: 20,
    marginBottom: 14,
    borderRadius: 16,
    borderWidth: 1,
    overflow: "hidden",
  },
  cardImageWrap: {
    height: 140,
    position: "relative",
  },
  imagePressable: { flex: 1, width: "100%" },
  favoriteButton: {
    position: "absolute",
    top: 10,
    right: 10,
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 2,
  },
  cardImage: {
    flex: 1,
    width: "100%",
  },
  cardImagePlaceholder: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  unavailableBadge: {
    position: "absolute",
    top: 10,
    left: 10,
    backgroundColor: "#FF4444",
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  unavailableBadgeText: {
    color: "#fff",
    fontSize: 11,
    fontWeight: "800",
  },
  priceBadge: {
    position: "absolute",
    bottom: 10,
    right: 10,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  priceBadgeText: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "800",
  },
  cardBody: {
    padding: 14,
  },
  cardTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  cardName: {
    fontSize: 16,
    fontWeight: "800",
    flex: 1,
    marginRight: 8,
  },
  genderBadge: {
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  genderText: {
    fontSize: 11,
    fontWeight: "700",
  },
  locRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginBottom: 8,
  },
  locText: { fontSize: 12 },
  roomRow: { flexDirection: "row", marginBottom: 8, gap: 6 },
  roomBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  roomText: { fontSize: 11, fontWeight: "700" },
  amenitiesScroll: { marginBottom: 10 },
  amenityChip: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginRight: 6,
  },
  amenityText: { fontSize: 11 },
  cardFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  ownerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  ownerText: { fontSize: 12 },
  contactBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 8,
  },
  contactBtnText: { fontSize: 12, fontWeight: "700" },
  empty: { alignItems: "center", paddingVertical: 60, paddingHorizontal: 30 },
  emptyTitle: { fontSize: 18, fontWeight: "700", marginTop: 16, marginBottom: 8 },
  emptySub: { fontSize: 14, textAlign: "center" },
});
