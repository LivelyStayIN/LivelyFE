import { Feather } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import {
  Alert,
  Image,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import ContactUnlockModal from "@/components/ContactUnlockModal";
import { useApp } from "@/context/AppContext";
import { useColors } from "@/hooks/useColors";

export default function PGDetailScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const {
    pgListings,
    user,
    isContactUnlocked,
    getListingContact,
    isPGFavorite,
    togglePGFavorite,
  } = useApp();
  const [contactGateVisible, setContactGateVisible] = useState(false);
  const listing = pgListings.find((pg) => pg.id === id);
  const contactKey = listing ? `pg:${listing.id}` : "";
  const contactUnlocked = Boolean(
    listing && (listing.owner_id === user?.id || isContactUnlocked(contactKey))
  );
  const [contactPhone, setContactPhone] = useState("");

  useEffect(() => {
    let active = true;
    if (!listing || !contactUnlocked) {
      setContactPhone("");
      return () => {
        active = false;
      };
    }

    setContactPhone("");
    void getListingContact("pg", listing.id)
      .then((phone) => {
        if (active) setContactPhone(phone);
      })
      .catch(() => {
        if (active) setContactPhone("");
      });

    return () => {
      active = false;
    };
  }, [listing?.id, contactUnlocked, getListingContact]);

  if (!listing) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={[styles.errorView, { paddingTop: insets.top + 20 }]}>
          <Feather name="alert-circle" size={48} color={colors.mutedForeground} />
          <Text style={[styles.errorText, { color: colors.foreground }]}>PG listing not found</Text>
          <Pressable onPress={() => router.back()} style={[styles.backAction, { backgroundColor: colors.primary }]}>
            <Text style={styles.primaryButtonText}>Go back</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const pgSaved = isPGFavorite(listing.id);

  const handleCall = () => {
    if (!contactUnlocked) {
      setContactGateVisible(true);
      return;
    }
    void getListingContact("pg", listing.id)
      .then((phone) => {
        setContactPhone(phone);
        const phoneUrl = `tel:${phone.replace(/\s/g, "")}`;
        return Linking.canOpenURL(phoneUrl).then((canOpen) => {
          if (canOpen) return Linking.openURL(phoneUrl);
          Alert.alert("Cannot make call", "Your device doesn't support this action.");
        });
      })
      .catch((error: unknown) =>
        Alert.alert(
          "Contact unavailable",
          error instanceof Error ? error.message : "Could not load the owner's phone number."
        )
      );
  };

  const handleWhatsApp = () => {
    if (!contactUnlocked) {
      setContactGateVisible(true);
      return;
    }
    void getListingContact("pg", listing.id)
      .then((phone) => {
        setContactPhone(phone);
        const number = phone.replace(/[^0-9]/g, "");
        const message = encodeURIComponent(`Hi, I'm interested in ${listing.name} in ${listing.locality}.`);
        return Linking.openURL(`https://wa.me/${number}?text=${message}`);
      })
      .catch((error: unknown) =>
        Alert.alert(
          "Contact unavailable",
          error instanceof Error ? error.message : "Could not open WhatsApp."
        )
      );
  };

  const handleShare = async () => {
    try {
      await Share.share({
        message: `Check out ${listing.name} on Lively: ${listing.locality}, ${listing.city} — ₹${listing.price.toLocaleString("en-IN")}/mo`,
        title: listing.name,
      });
    } catch (_) {}
  };

  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;
  const roomLabel = `${listing.roomType.charAt(0).toUpperCase()}${listing.roomType.slice(1)} Sharing`;
  const genderLabel = listing.gender.charAt(0).toUpperCase() + listing.gender.slice(1);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 92 + bottomPad }}
      >
        <View style={styles.hero}>
          <Image source={{ uri: listing.image }} style={styles.heroImage} resizeMode="cover" />
          <Pressable
            onPress={() => router.back()}
            style={[styles.overlayButton, { top: (Platform.OS === "web" ? 20 : insets.top) + 8, left: 16 }]}
            hitSlop={8}
            accessibilityLabel="Go back"
          >
            <Feather name="arrow-left" size={20} color="#fff" />
          </Pressable>
          <Pressable
            onPress={handleShare}
            style={[styles.overlayButton, { top: (Platform.OS === "web" ? 20 : insets.top) + 8, right: 62 }]}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Share listing"
          >
            <Feather name="share-2" size={18} color="#fff" />
          </Pressable>
          <Pressable
            onPress={() => void togglePGFavorite(listing.id)}
            style={[styles.overlayButton, { top: (Platform.OS === "web" ? 20 : insets.top) + 8, right: 16 }]}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityState={{ selected: pgSaved }}
            accessibilityLabel={pgSaved ? "Remove PG from saved properties" : "Save PG property"}
            testID={`pg-detail-save-${listing.id}`}
          >
            <Feather name="heart" size={19} color={pgSaved ? colors.primary : "#fff"} />
          </Pressable>
          {!listing.available && (
            <View style={styles.fullBadge}>
              <Text style={styles.fullBadgeText}>Currently full</Text>
            </View>
          )}
        </View>

        <View style={styles.content}>
          <View style={styles.titleRow}>
            <View style={styles.titleCopy}>
              <Text style={[styles.title, { color: colors.foreground }]}>{listing.name}</Text>
              <View style={styles.locationRow}>
                <Feather name="map-pin" size={14} color={colors.mutedForeground} />
                <Text style={[styles.location, { color: colors.mutedForeground }]}>
                  {listing.locality}, {listing.city}
                </Text>
              </View>
            </View>
            <Text style={[styles.price, { color: colors.primary }]}>
              ₹{listing.price.toLocaleString("en-IN")}
              <Text style={[styles.perMonth, { color: colors.mutedForeground }]}>/mo</Text>
            </Text>
          </View>

          <View style={styles.badges}>
            <View style={[styles.badge, { backgroundColor: colors.primaryLight }]}>
              <Feather name="users" size={13} color={colors.primaryDark} />
              <Text style={[styles.badgeText, { color: colors.primaryDark }]}>{roomLabel}</Text>
            </View>
            <View style={[styles.badge, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Feather name="user" size={13} color={colors.mutedForeground} />
              <Text style={[styles.badgeText, { color: colors.foreground }]}>{genderLabel}</Text>
            </View>
            <View style={[styles.badge, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Feather name="check-circle" size={13} color={listing.available ? colors.success : colors.mutedForeground} />
              <Text style={[styles.badgeText, { color: colors.foreground }]}>
                {listing.available ? "Available" : "Full"}
              </Text>
            </View>
          </View>

          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>About this PG</Text>
          <Text style={[styles.description, { color: colors.mutedForeground }]}>{listing.description}</Text>

          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Amenities</Text>
          <View style={styles.amenities}>
            {listing.amenities.map((amenity) => (
              <View
                key={amenity}
                style={[styles.amenity, { backgroundColor: colors.card, borderColor: colors.border }]}
              >
                <Text style={[styles.amenityText, { color: colors.foreground }]}>{amenity}</Text>
              </View>
            ))}
          </View>

          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Listed by</Text>
          <View style={[styles.ownerCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={[styles.ownerAvatar, { backgroundColor: colors.primaryLight }]}>
              <Text style={[styles.ownerAvatarText, { color: colors.primaryDark }]}>
                {listing.owner_name.charAt(0)}
              </Text>
            </View>
            <View style={styles.ownerCopy}>
              <Text style={[styles.ownerName, { color: colors.foreground }]}>{listing.owner_name}</Text>
              <Text style={[styles.ownerPhone, { color: colors.mutedForeground }]}>
                {contactUnlocked ? contactPhone || "Loading contact…" : "Contact hidden until unlocked"}
              </Text>
            </View>
            <Feather name="check-circle" size={18} color={colors.success} />
          </View>
        </View>
      </ScrollView>

      <View
        style={[
          styles.actionBar,
          { backgroundColor: colors.background, borderTopColor: colors.border, paddingBottom: bottomPad + 12 },
        ]}
      >
        <Pressable
          onPress={handleCall}
          style={({ pressed }) => [styles.callButton, { backgroundColor: colors.primary, opacity: pressed ? 0.9 : 1 }]}
        >
          <Feather name="phone" size={16} color="#fff" />
          <Text style={styles.primaryButtonText}>
            {contactUnlocked ? "Call Owner" : "Unlock contact"}
          </Text>
        </Pressable>
        <Pressable
          onPress={handleWhatsApp}
          style={({ pressed }) => [styles.whatsappButton, { opacity: pressed ? 0.9 : 1 }]}
        >
          <Feather name="message-circle" size={16} color="#fff" />
          <Text style={styles.primaryButtonText}>
            {contactUnlocked ? "WhatsApp" : "Unlock contact"}
          </Text>
        </Pressable>
      </View>
      <ContactUnlockModal
        visible={contactGateVisible}
        listingType="pg"
        listingId={listing.id}
        contactLabel={listing.name}
        onClose={() => setContactGateVisible(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  errorView: { flex: 1, alignItems: "center", paddingHorizontal: 30 },
  errorText: { fontSize: 18, fontWeight: "700", marginTop: 16, marginBottom: 20 },
  backAction: {
    height: 44,
    paddingHorizontal: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  hero: { height: 290, position: "relative" },
  heroImage: { width: "100%", height: "100%" },
  overlayButton: {
    position: "absolute",
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(0,0,0,0.45)",
    alignItems: "center",
    justifyContent: "center",
  },
  fullBadge: {
    position: "absolute",
    left: 16,
    bottom: 16,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: "#FF4444",
  },
  fullBadgeText: { color: "#fff", fontSize: 12, fontWeight: "800" },
  content: { padding: 20 },
  titleRow: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 12 },
  titleCopy: { flex: 1 },
  title: { fontSize: 24, fontWeight: "900" },
  locationRow: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 7 },
  location: { fontSize: 14 },
  price: { fontSize: 20, fontWeight: "900" },
  perMonth: { fontSize: 12, fontWeight: "600" },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 18 },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  badgeText: { fontSize: 12, fontWeight: "700" },
  sectionTitle: { fontSize: 18, fontWeight: "900", marginTop: 24, marginBottom: 9 },
  description: { fontSize: 14, lineHeight: 21 },
  amenities: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  amenity: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 11, paddingVertical: 7 },
  amenityText: { fontSize: 12, fontWeight: "600" },
  ownerCard: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
  },
  ownerAvatar: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center" },
  ownerAvatarText: { fontSize: 18, fontWeight: "900" },
  ownerCopy: { flex: 1, marginLeft: 11 },
  ownerName: { fontSize: 15, fontWeight: "800" },
  ownerPhone: { fontSize: 12, marginTop: 3 },
  actionBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    borderTopWidth: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
    flexDirection: "row",
    gap: 10,
  },
  callButton: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  whatsappButton: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    backgroundColor: "#25D366",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  primaryButtonText: { color: "#fff", fontSize: 14, fontWeight: "800" },
});