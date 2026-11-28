import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import FeaturedCard from "@/components/FeaturedCard";
import LocationPickerModal from "@/components/LocationPickerModal";
import { useApp } from "@/context/AppContext";
import { Property } from "@/data/properties";
import { NearbyProperty } from "@/data/locations";
import {
  getNearbyLocationLabel,
  NEARBY_RADIUS_KM,
} from "@/data/locations";
import { getNearbyProperties as getNearbyPropertiesFromSupabase } from "@/lib/livelyApi";
import { useColors } from "@/hooks/useColors";

const HEADER_SCROLL_THRESHOLD = 72;

export default function HomeScreen() {
  const colors = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const {
    properties,
    propertiesError,
    recentlyViewed,
    user,
    selectedLocation,
    locationReady,
    saveLocation,
  } = useApp();
  const [locationPickerOpen, setLocationPickerOpen] = useState(false);
  const [nearbyProperties, setNearbyProperties] = useState<NearbyProperty[]>([]);
  const [nearbyLoading, setNearbyLoading] = useState(false);
  const [nearbyError, setNearbyError] = useState<string | null>(null);
  const locationLabel =
    selectedLocation?.label === "Current location"
      ? getNearbyLocationLabel(selectedLocation) ?? selectedLocation.label
      : selectedLocation?.label ?? "Choose an area";

  const { width: screenWidth } = useWindowDimensions();

  const recentProps = useMemo(
    () =>
      recentlyViewed
        .map((id) => properties.find((property) => property.id === id))
        .filter((property): property is Property => Boolean(property)),
    [recentlyViewed, properties]
  );

  useEffect(() => {
    let active = true;
    if (!selectedLocation) {
      setNearbyProperties([]);
      setNearbyError(null);
      setNearbyLoading(false);
      return () => {
        active = false;
      };
    }

    setNearbyLoading(true);
    setNearbyError(null);
    void getNearbyPropertiesFromSupabase(selectedLocation, NEARBY_RADIUS_KM)
      .then((results) => {
        if (active) setNearbyProperties(results);
      })
      .catch((error: unknown) => {
        if (active) {
          setNearbyError(
            error instanceof Error ? error.message : "Could not load nearby homes."
          );
        }
      })
      .finally(() => {
        if (active) setNearbyLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedLocation]);
  const snapInterval = useMemo(() => (screenWidth - 20 - 8 - 12) / 2 + 12, [screenWidth]);

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const tabBarHeight = Platform.OS === "web" ? 84 : 60 + insets.bottom;

  const scrollY = useRef(new Animated.Value(0)).current;

  const compactOpacity = scrollY.interpolate({
    inputRange: [HEADER_SCROLL_THRESHOLD - 20, HEADER_SCROLL_THRESHOLD + 20],
    outputRange: [0, 1],
    extrapolate: "clamp",
  });

  const compactTranslateY = scrollY.interpolate({
    inputRange: [HEADER_SCROLL_THRESHOLD - 20, HEADER_SCROLL_THRESHOLD + 20],
    outputRange: [-24, 0],
    extrapolate: "clamp",
  });

  if (locationReady && !selectedLocation) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <LocationPickerModal
          visible
          required
          onSelect={saveLocation}
          onDismiss={() => setLocationPickerOpen(false)}
        />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* ── Compact sticky header (appears on scroll) ── */}
      <Animated.View
        style={[
          styles.stickyBar,
          {
            paddingTop: topPad,
            backgroundColor: colors.background,
            borderBottomColor: colors.border,
            opacity: compactOpacity,
            transform: [{ translateY: compactTranslateY }],
          },
        ]}
        pointerEvents="none"
      >
        <Text style={[styles.stickyTitle, { color: colors.foreground }]} numberOfLines={1}>
          Find your perfect home
        </Text>
      </Animated.View>

      {/* ── Scrollable content ── */}
      <Animated.ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: tabBarHeight + 20 }}
        onScroll={Animated.event(
          [{ nativeEvent: { contentOffset: { y: scrollY } } }],
          { useNativeDriver: true }
        )}
        scrollEventThrottle={16}
      >
        {/* Original header — stays inside scroll */}
        <View style={[styles.header, { paddingTop: topPad + 10 }]}>
          <View style={styles.headerCopy}>
            <Text style={[styles.greeting, { color: colors.mutedForeground }]}>
              {user ? `Hello, ${user.name.split(" ")[0]}` : "Hello"}
            </Text>
            <Pressable
              onPress={() => setLocationPickerOpen(true)}
              accessibilityRole="button"
              accessibilityLabel={`Location: ${locationLabel}. Tap to change location`}
              testID="home-location-selector"
              style={({ pressed }) => [
                styles.locationButton,
                { opacity: pressed ? 0.65 : 1 },
              ]}
            >
              <Feather name="map-pin" size={14} color={colors.primary} />
              <Text
                style={[styles.locationLabel, { color: colors.foreground }]}
                numberOfLines={1}
              >
                {locationLabel}
              </Text>
            </Pressable>
            <Text style={[styles.headline, { color: colors.foreground }]}>
              {"Find your\nperfect home"}
            </Text>
          </View>
          <Pressable
            onPress={() => router.push("/auth/login" as any)}
            style={[styles.avatarBtn, { backgroundColor: colors.primaryLight }]}
          >
            {user ? (
              <Text style={[styles.avatarText, { color: colors.primaryDark }]}>
                {user.name.charAt(0).toUpperCase()}
              </Text>
            ) : (
              <Feather name="user" size={20} color={colors.primaryDark} />
            )}
          </Pressable>
        </View>

        <Text style={[styles.sectionLabel, { color: colors.mutedForeground }]}>
          WHAT ARE YOU LOOKING FOR?
        </Text>

        <View style={styles.ctaRow}>
          <Pressable
            onPress={() => router.push("/search?type=rent" as any)}
            style={({ pressed }) => [
              styles.ctaCard,
              { backgroundColor: colors.primary, opacity: pressed ? 0.9 : 1 },
            ]}
          >
            <View style={styles.ctaIcon}>
              <Feather name="key" size={22} color="#fff" />
            </View>
            <Text style={styles.ctaTitle}>Rent</Text>
            <Text style={styles.ctaSub}>Find homes to rent</Text>
            <View style={styles.ctaArrow}>
              <Feather name="arrow-right" size={18} color="rgba(255,255,255,0.7)" />
            </View>
          </Pressable>

          <Pressable
            onPress={() => router.push("/search?type=sell" as any)}
            style={({ pressed }) => [
              styles.ctaCard,
              { backgroundColor: colors.dark, opacity: pressed ? 0.9 : 1 },
            ]}
          >
            <View style={[styles.ctaIcon, { backgroundColor: colors.primary }]}>
              <Feather name="home" size={22} color="#fff" />
            </View>
            <Text style={styles.ctaTitle}>Buy / Sell</Text>
            <Text style={[styles.ctaSub, { color: "rgba(255,255,255,0.7)" }]}>
              Buy or sell flats
            </Text>
            <View style={styles.ctaArrow}>
              <Feather name="arrow-right" size={18} color="rgba(255,255,255,0.7)" />
            </View>
          </Pressable>
        </View>

        <Pressable
          onPress={() => router.push("/list" as any)}
          style={({ pressed }) => [
            styles.quickBanner,
            {
              backgroundColor: colors.primaryLight,
              borderColor: "rgba(255,138,76,0.2)",
              opacity: pressed ? 0.9 : 1,
            },
          ]}
        >
          <View style={[styles.quickBannerIcon, { backgroundColor: colors.background }]}>
            <Feather name="plus" size={18} color={colors.foreground} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.quickBannerTitle, { color: colors.foreground }]}>
              List your property
            </Text>
            <Text style={[styles.quickBannerSub, { color: colors.mutedForeground }]}>
              Free listing · Reach lakhs of buyers
            </Text>
          </View>
          <Feather name="chevron-right" size={16} color={colors.mutedForeground} />
        </Pressable>

        <Pressable
          onPress={() => router.push("/search-pg" as any)}
          style={({ pressed }) => [
            styles.quickBanner,
            {
              backgroundColor: colors.primaryLight,
              borderColor: "rgba(255,138,76,0.2)",
              opacity: pressed ? 0.9 : 1,
            },
          ]}
        >
          <View style={[styles.quickBannerIcon, { backgroundColor: colors.primary }]}>
            <Feather name="search" size={18} color="#fff" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.quickBannerTitle, { color: colors.primaryDark }]}>
              Search PG
            </Text>
            <Text style={[styles.quickBannerSub, { color: colors.primaryDark, opacity: 0.7 }]}>
              Paying guest rooms near you
            </Text>
          </View>
          <Feather name="chevron-right" size={16} color={colors.primaryDark} />
        </Pressable>

        <Pressable
          onPress={() => router.push("/list-pg" as any)}
          style={({ pressed }) => [
            styles.quickBanner,
            {
              backgroundColor: colors.primaryLight,
              borderColor: "rgba(255,138,76,0.2)",
              opacity: pressed ? 0.9 : 1,
            },
          ]}
        >
          <View style={[styles.quickBannerIcon, { backgroundColor: colors.background }]}>
            <Feather name="plus" size={18} color={colors.foreground} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.quickBannerTitle, { color: colors.foreground }]}>
              List your PG
            </Text>
            <Text style={[styles.quickBannerSub, { color: colors.mutedForeground }]}>
              Free listing · Reach paying guests
            </Text>
          </View>
          <Feather name="chevron-right" size={16} color={colors.mutedForeground} />
        </Pressable>

        <View style={styles.sectionHead}>
          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
            Homes near you
          </Text>
          <Pressable onPress={() => router.push("/search" as any)} accessibilityRole="button">
            <Text style={[styles.viewAll, { color: colors.primary }]}>Browse all</Text>
          </Pressable>
        </View>

        <Text style={[styles.radiusCaption, { color: colors.mutedForeground }]}>
          Within {NEARBY_RADIUS_KM} km
          {selectedLocation ? ` · ${nearbyProperties.length} ${nearbyProperties.length === 1 ? "home" : "homes"}` : ""}
        </Text>

        {nearbyError || propertiesError ? (
          <View
            style={[
              styles.nearbyEmptyState,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <Feather name="alert-circle" size={18} color={colors.destructive} />
            <Text style={[styles.nearbyEmptyText, { color: colors.mutedForeground }]}>
              {nearbyError ?? propertiesError}
            </Text>
          </View>
        ) : selectedLocation && nearbyProperties.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.featScroll}
            snapToInterval={snapInterval}
            decelerationRate="fast"
          >
            {nearbyProperties.slice(0, 6).map(({ property, distanceKm }) => (
              <FeaturedCard key={property.id} property={property} distanceKm={distanceKm} />
            ))}
          </ScrollView>
        ) : selectedLocation ? (
          <View
            style={[
              styles.nearbyEmptyState,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={[styles.emptyLocationIcon, { backgroundColor: colors.primaryLight }]}>
              <Feather name="home" size={19} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.nearbyEmptyTitle, { color: colors.foreground }]}>
                {nearbyLoading ? "Loading nearby homes..." : `No homes within ${NEARBY_RADIUS_KM} km yet`}
              </Text>
              <Text style={[styles.nearbyEmptyText, { color: colors.mutedForeground }]}>
                {nearbyLoading ? "Listings will appear here when available." : "Try another area or browse all listings."}
              </Text>
            </View>
            <Pressable
              onPress={() => setLocationPickerOpen(true)}
              accessibilityRole="button"
              accessibilityLabel="Choose another location"
              hitSlop={8}
            >
              <Feather name="edit-2" size={17} color={colors.primary} />
            </Pressable>
          </View>
        ) : (
          <View
            style={[
              styles.nearbyEmptyState,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <Feather name="crosshair" size={18} color={colors.primary} />
            <Text style={[styles.nearbyEmptyText, { color: colors.mutedForeground }]}>
              Choose your location to see homes nearby.
            </Text>
          </View>
        )}

        {recentProps.length > 0 && (
          <>
            <View style={[styles.sectionHead, { marginTop: 24 }]}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Text style={[styles.sectionTitle, { color: colors.foreground }]}>
                  Recently viewed
                </Text>
                <View style={[styles.recentBadge, { backgroundColor: colors.primaryLight }]}>
                  <Text style={[styles.recentBadgeText, { color: colors.primaryDark }]}>
                    {recentProps.length}
                  </Text>
                </View>
              </View>
              <Pressable onPress={() => router.push("/recently-viewed" as any)}>
                <Text style={[styles.viewAll, { color: colors.primary }]}>View all</Text>
              </Pressable>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.featScroll}
              snapToInterval={snapInterval}
              decelerationRate="fast"
            >
                {recentProps.map((property) => (
                  <FeaturedCard
                    key={property.id}
                    property={property}
                  />
              ))}
            </ScrollView>
          </>
        )}

        <View style={{ marginTop: 24 }}>
          <Text style={[styles.sectionTitle, { color: colors.foreground, paddingHorizontal: 20, marginBottom: 12 }]}>
            Manage
          </Text>
          <Pressable
            onPress={() => router.push("/(tabs)/list?tab=myListings" as any)}
            style={({ pressed }) => [
              styles.quickBanner,
              {
                backgroundColor: colors.primaryLight,
                borderColor: "rgba(255,138,76,0.2)",
                opacity: pressed ? 0.9 : 1,
              },
            ]}
          >
            <View style={[styles.quickBannerIcon, { backgroundColor: colors.primary }]}>
              <Feather name="briefcase" size={18} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.quickBannerTitle, { color: colors.primaryDark }]}>
                Manage your Properties
              </Text>
              <Text style={[styles.quickBannerSub, { color: colors.primaryDark, opacity: 0.7 }]}>
                View and edit your active listings
              </Text>
            </View>
            <Feather name="chevron-right" size={16} color={colors.primaryDark} />
          </Pressable>

          <Pressable
            onPress={() => router.push("/my-rentals" as any)}
            style={({ pressed }) => [
              styles.quickBanner,
              {
                backgroundColor: colors.primaryLight,
                borderColor: "rgba(255,138,76,0.2)",
                opacity: pressed ? 0.88 : 1,
              },
            ]}
          >
            <View style={[styles.quickBannerIcon, { backgroundColor: colors.primary }]}>
              <Feather name="key" size={18} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.quickBannerTitle, { color: colors.primaryDark }]}>My Rented Properties</Text>
              <Text style={[styles.quickBannerSub, { color: colors.primaryDark, opacity: 0.7 }]}>
                Track rent · Pay online · Store details
              </Text>
            </View>
            <Feather name="chevron-right" size={16} color={colors.primaryDark} />
          </Pressable>
        </View>
      </Animated.ScrollView>

      <LocationPickerModal
        visible={locationPickerOpen}
        required={false}
        onSelect={saveLocation}
        onDismiss={() => setLocationPickerOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },

  stickyBar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    paddingHorizontal: 20,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  stickyTitle: {
    fontSize: 18,
    fontWeight: "900",
  },

  header: {
    paddingHorizontal: 20,
    paddingBottom: 18,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  headerCopy: {
    flex: 1,
    marginRight: 12,
  },
  greeting: {
    fontSize: 13,
    marginBottom: 2,
  },
  headline: {
    fontSize: 28,
    fontWeight: "900",
    lineHeight: 34,
    marginTop: 6,
  },
  locationButton: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    minHeight: 28,
    paddingVertical: 3,
  },
  locationLabel: {
    fontSize: 13,
    fontWeight: "600",
    flexShrink: 1,
  },
  avatarBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  avatarText: {
    fontSize: 18,
    fontWeight: "800",
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.2,
    paddingHorizontal: 20,
    marginBottom: 12,
  },
  ctaRow: {
    flexDirection: "row",
    paddingHorizontal: 20,
    gap: 12,
    marginBottom: 20,
  },
  ctaCard: {
    flex: 1,
    borderRadius: 20,
    padding: 16,
    minHeight: 160,
    position: "relative",
  },
  ctaIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: "rgba(255,255,255,0.18)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  ctaTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#fff",
    marginBottom: 2,
  },
  ctaSub: {
    fontSize: 12,
    color: "rgba(255,255,255,0.82)",
  },
  ctaArrow: {
    position: "absolute",
    bottom: 14,
    right: 14,
  },
  quickBanner: {
    marginHorizontal: 20,
    marginBottom: 10,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    gap: 12,
  },
  quickBannerIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  quickBannerTitle: {
    fontSize: 14,
    fontWeight: "800",
    marginBottom: 1,
  },
  quickBannerSub: {
    fontSize: 11,
  },
  sectionHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: "800",
  },
  radiusCaption: {
    paddingHorizontal: 20,
    marginTop: -6,
    marginBottom: 12,
    fontSize: 12,
    fontWeight: "600",
  },
  nearbyEmptyState: {
    marginHorizontal: 20,
    marginBottom: 4,
    padding: 14,
    borderWidth: 1,
    borderRadius: 16,
    minHeight: 74,
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
  },
  emptyLocationIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  nearbyEmptyTitle: {
    fontSize: 13,
    fontWeight: "800",
    marginBottom: 3,
  },
  nearbyEmptyText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
  },
  viewAll: {
    fontSize: 14,
    fontWeight: "700",
  },
  featScroll: {
    paddingLeft: 20,
    paddingRight: 8,
  },
  recentBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 99,
  },
  recentBadgeText: {
    fontSize: 12,
    fontWeight: "800",
  },
});
