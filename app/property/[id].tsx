import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
import {
  Alert,
  Image,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import ContactUnlockModal from "@/components/ContactUnlockModal";
import { useApp } from "@/context/AppContext";
import { formatPrice } from "@/data/properties";
import { useColors } from "@/hooks/useColors";

export default function PropertyDetailScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { width: viewportWidth, height: viewportHeight } = useWindowDimensions();
  const router = useRouter();
  const { id, returnTo } = useLocalSearchParams<{ id: string; returnTo?: string }>();
  const {
    properties,
    user,
    isFavorite,
    toggleFavorite,
    isContactUnlocked,
    getListingContact,
    propertyBoostsReady,
    getPropertyBoostStatus,
    completePropertyBoost,
  } = useApp();
  const property = properties.find((p) => p.id === id);
  const isOwner = property?.owner_id === user?.id;
  const contactKey = property ? `property:${property.id}` : "";
  const contactUnlocked = Boolean(property && (isOwner || isContactUnlocked(contactKey)));
  const [contactGateVisible, setContactGateVisible] = useState(false);
  const [contactPhone, setContactPhone] = useState("");
  const [photoViewerVisible, setPhotoViewerVisible] = useState(false);
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const [currentTime, setCurrentTime] = useState(() => Date.now());
  const [boostAdStep, setBoostAdStep] = useState<1 | 2 | null>(null);
  const [boostAdEndsAt, setBoostAdEndsAt] = useState<number | null>(null);
  const propertyGalleryRef = useRef<ScrollView | null>(null);
  const photoViewerRef = useRef<ScrollView | null>(null);
  const boostCompletionStarted = useRef(false);

  useEffect(() => {
    let active = true;
    if (!property || !contactUnlocked) {
      setContactPhone("");
      return () => {
        active = false;
      };
    }

    setContactPhone("");
    void getListingContact("property", property.id)
      .then((phone) => {
        if (active) setContactPhone(phone);
      })
      .catch(() => {
        if (active) setContactPhone("");
      });

    return () => {
      active = false;
    };
  }, [property?.id, contactUnlocked, getListingContact]);

  useEffect(() => {
    if (!isOwner && boostAdStep === null) return;
    const timer = setInterval(() => setCurrentTime(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [isOwner, boostAdStep]);

  useEffect(() => {
    if (boostAdStep === null || boostAdEndsAt === null || !property) return;

    const timer = setTimeout(() => {
      if (boostAdStep === 1) {
        const nextAdStartsAt = Date.now();
        setCurrentTime(nextAdStartsAt);
        setBoostAdStep(2);
        setBoostAdEndsAt(nextAdStartsAt + 30_000);
        return;
      }

      if (boostCompletionStarted.current) return;
      boostCompletionStarted.current = true;
      void completePropertyBoost(property.id)
        .then((boosted) => {
          setBoostAdStep(null);
          setBoostAdEndsAt(null);
          boostCompletionStarted.current = false;
          if (boosted) {
            Alert.alert(
              "Property boosted",
              "Your boost is active. You can boost this property again in 6 hours, up to twice per day."
            );
          } else {
            Alert.alert(
              "Boost unavailable",
              "The boost limit or cooldown changed before this boost could be saved."
            );
          }
        })
        .catch(() => {
          setBoostAdStep(null);
          setBoostAdEndsAt(null);
          boostCompletionStarted.current = false;
          Alert.alert("Boost not saved", "Your boost could not be saved. Please try again.");
        });
    }, Math.max(0, boostAdEndsAt - Date.now()));

    return () => clearTimeout(timer);
  }, [boostAdStep, boostAdEndsAt, property, completePropertyBoost]);

  const handleBack = () => {
    if (returnTo === "manage") {
      router.dismissTo({
        pathname: "/(tabs)/list",
        params: { tab: "myListings" },
      } as any);
      return;
    }

    if (returnTo === "my-listings") {
      router.dismissTo("/my-listings" as any);
      return;
    }

    if (router.canGoBack()) {
      router.back();
      return;
    }

    router.replace("/(tabs)" as any);
  };

  const fav = property ? isFavorite(property.id) : false;

  if (!property) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={[styles.errorView, { paddingTop: insets.top + 20 }]}>
          <Feather name="alert-circle" size={48} color={colors.mutedForeground} />
          <Text style={[styles.errorText, { color: colors.foreground }]}>Property not found</Text>
          <Pressable onPress={handleBack} style={[styles.backBtn2, { backgroundColor: colors.primary }]}>
            <Text style={{ color: "#fff", fontWeight: "700" }}>Go back</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const boostStatus = getPropertyBoostStatus(property.id, currentTime);
  const boostAdSecondsRemaining =
    boostAdEndsAt === null
      ? 30
      : Math.max(0, Math.ceil((boostAdEndsAt - currentTime) / 1000));
  const boostAvailabilityText = !propertyBoostsReady
    ? "Checking boost availability…"
    : !boostStatus.canBoost && boostStatus.nextBoostAt !== null
      ? `Next boost in ${formatBoostCountdown(boostStatus.nextBoostAt - currentTime)}`
      : `${2 - boostStatus.boostsToday} boost${2 - boostStatus.boostsToday === 1 ? "" : "s"} left today · 2 × 30-second ads`;

  const cancelBoostAds = () => {
    setBoostAdStep(null);
    setBoostAdEndsAt(null);
    boostCompletionStarted.current = false;
  };

  const startBoostAds = () => {
    if (!propertyBoostsReady || !boostStatus.canBoost) return;
    const firstAdStartsAt = Date.now();
    boostCompletionStarted.current = false;
    setCurrentTime(firstAdStartsAt);
    setBoostAdStep(1);
    setBoostAdEndsAt(firstAdStartsAt + 30_000);
  };

  const handleCall = () => {
    if (!isOwner && !contactUnlocked) {
      setContactGateVisible(true);
      return;
    }
    void getListingContact("property", property.id)
      .then((phoneNumber) => {
        setContactPhone(phoneNumber);
        const phone = `tel:${phoneNumber.replace(/\s/g, "")}`;
        return Linking.canOpenURL(phone).then((can) => {
          if (can) return Linking.openURL(phone);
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
    if (!isOwner && !contactUnlocked) {
      setContactGateVisible(true);
      return;
    }
    void getListingContact("property", property.id)
      .then((phoneNumber) => {
        setContactPhone(phoneNumber);
        const waNumber = phoneNumber.replace(/[^0-9]/g, "");
        const msg = encodeURIComponent(`Hi, I'm interested in your property: ${property.title} listed on Lively.`);
        return Linking.openURL(`https://wa.me/${waNumber}?text=${msg}`);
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
        message: `Check out this property on Lively: ${property.title} in ${property.locality}, ${property.city} — ${formatPrice(property.price, property.listing_type)}`,
        title: property.title,
      });
    } catch (_) {}
  };

  const handleFav = () => {
    toggleFavorite(property.id);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const images = [property.image, ...(property.extra_images ?? [])];
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;
  const openPhotoViewer = (index: number) => {
    setActivePhotoIndex(index);
    setPhotoViewerVisible(true);
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: (isOwner ? 112 : 80) + bottomPad }}
      >
        <View style={styles.imgContainer}>
          <ScrollView
            ref={propertyGalleryRef}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            style={styles.imgScroll}
            onMomentumScrollEnd={(event) => {
              const index = Math.round(event.nativeEvent.contentOffset.x / viewportWidth);
              setActivePhotoIndex(Math.max(0, Math.min(images.length - 1, index)));
            }}
          >
            {images.map((img, idx) => (
              <Pressable
                key={`${img}-${idx}`}
                onPress={() => openPhotoViewer(idx)}
                style={[styles.imagePressable, { width: viewportWidth }]}
                accessibilityRole="button"
                accessibilityLabel={`Open property photo ${idx + 1} of ${images.length}`}
                accessibilityHint="Opens the photo gallery"
                testID={`open-property-image-${idx + 1}`}
              >
                <Image source={{ uri: img }} style={styles.img} resizeMode="cover" />
              </Pressable>
            ))}
          </ScrollView>
          {images.length > 1 && (
            <View pointerEvents="none" style={styles.photoCountPill}>
              <Feather name="maximize-2" size={12} color="#fff" />
              <Text style={styles.photoCountText}>
                {activePhotoIndex + 1} / {images.length}
              </Text>
            </View>
          )}
          <Pressable
            onPress={handleBack}
            style={[styles.overlayBtn, { top: (Platform.OS === "web" ? 20 : insets.top) + 8, left: 16 }]}
            hitSlop={8}
          >
            <Feather name="arrow-left" size={20} color="#fff" />
          </Pressable>
          <Pressable
            onPress={handleFav}
            style={[
              styles.overlayBtn,
              {
                top: (Platform.OS === "web" ? 20 : insets.top) + 8,
                right: 16,
                backgroundColor: fav ? colors.primary : "rgba(0,0,0,0.45)",
              },
            ]}
            hitSlop={8}
          >
            <Feather name="heart" size={20} color="#fff" />
          </Pressable>
        </View>

        <View style={styles.content}>
          <View style={styles.priceRow}>
            <Text style={[styles.price, { color: colors.foreground }]}>
              {formatPrice(property.price, property.listing_type)}
            </Text>
            <Pressable
              onPress={handleShare}
              style={[styles.shareBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
              hitSlop={8}
            >
              <Feather name="share-2" size={18} color={colors.foreground} />
            </Pressable>
          </View>
          <Text style={[styles.propTitle, { color: colors.mutedForeground }]}>
            {property.title} · {property.locality}, {property.city}
          </Text>

          <View style={styles.badges}>
            <View style={[styles.badge, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Feather name="grid" size={12} color={colors.mutedForeground} />
              <Text style={[styles.badgeText, { color: colors.foreground }]}>{property.bhk} BHK</Text>
            </View>
            <View style={[styles.badge, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Feather name="maximize" size={12} color={colors.mutedForeground} />
              <Text style={[styles.badgeText, { color: colors.foreground }]}>{property.area_sqft} sqft</Text>
            </View>
            <View style={[styles.badge, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Feather name="package" size={12} color={colors.mutedForeground} />
              <Text style={[styles.badgeText, { color: colors.foreground }]}>{property.furnishing}</Text>
            </View>
            <View style={[styles.badge, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Feather name="tag" size={12} color={colors.mutedForeground} />
              <Text style={[styles.badgeText, { color: colors.foreground }]}>
                {property.listing_type === "rent" ? "For Rent" : "For Sale"}
              </Text>
            </View>
          </View>

          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>About this property</Text>
          <Text style={[styles.desc, { color: colors.mutedForeground }]}>{property.description}</Text>

          {property.amenities.length > 0 && (
            <>
              <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Amenities</Text>
              <View style={styles.amenities}>
                {property.amenities.map((a) => (
                  <View key={a} style={[styles.amenityChip, { backgroundColor: colors.primaryLight, borderColor: "rgba(255,138,76,0.3)" }]}>
                    <Text style={[styles.amenityText, { color: colors.primaryDark }]}>{a}</Text>
                  </View>
                ))}
              </View>
            </>
          )}

          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>Owner</Text>
          <View style={[styles.ownerCard, { backgroundColor: colors.card }]}>
            <View style={[styles.ownerAvatar, { backgroundColor: colors.primaryLight }]}>
              <Text style={[styles.ownerAvatarText, { color: colors.primaryDark }]}>
                {property.owner_name.charAt(0)}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.ownerName, { color: colors.foreground }]}>{property.owner_name}</Text>
              <Text style={[styles.ownerSub, { color: colors.mutedForeground }]}>
                {contactUnlocked ? contactPhone || "Loading contact…" : "Contact hidden until unlocked"}
              </Text>
            </View>
            <Feather name="check-circle" size={18} color={colors.success} />
          </View>
        </View>
      </ScrollView>

      <Modal
        visible={photoViewerVisible}
        animationType="fade"
        presentationStyle="fullScreen"
        statusBarTranslucent
        onRequestClose={() => setPhotoViewerVisible(false)}
        onShow={() =>
          photoViewerRef.current?.scrollTo({
            x: activePhotoIndex * viewportWidth,
            y: 0,
            animated: false,
          })
        }
      >
        <View style={[styles.photoViewer, { backgroundColor: colors.dark }]}>
          <ScrollView
            ref={photoViewerRef}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(event) => {
              const index = Math.round(event.nativeEvent.contentOffset.x / viewportWidth);
              const nextIndex = Math.max(0, Math.min(images.length - 1, index));
              setActivePhotoIndex(nextIndex);
              propertyGalleryRef.current?.scrollTo({
                x: nextIndex * viewportWidth,
                y: 0,
                animated: false,
              });
            }}
          >
            {images.map((img, idx) => (
              <View
                key={`${img}-viewer-${idx}`}
                style={[
                  styles.photoViewerPage,
                  { width: viewportWidth, height: viewportHeight },
                ]}
              >
                <Image
                  source={{ uri: img }}
                  style={styles.photoViewerImage}
                  resizeMode="contain"
                  accessibilityLabel={`Property photo ${idx + 1} of ${images.length}`}
                />
              </View>
            ))}
          </ScrollView>
          <View
            pointerEvents="box-none"
            style={[
              styles.photoViewerHeader,
              { paddingTop: (Platform.OS === "web" ? 67 : insets.top) + 8 },
            ]}
          >
            <Pressable
              onPress={() => setPhotoViewerVisible(false)}
              style={styles.photoViewerClose}
              accessibilityRole="button"
              accessibilityLabel="Close photo gallery"
              testID="close-property-gallery"
              hitSlop={8}
            >
              <Feather name="x" size={24} color="#fff" />
            </Pressable>
            {images.length > 1 && (
              <Text style={styles.photoViewerCounter}>
                {activePhotoIndex + 1} / {images.length}
              </Text>
            )}
          </View>
        </View>
      </Modal>

      <View
        style={[
          styles.actionBar,
          isOwner && styles.ownerBoostBar,
          { backgroundColor: colors.background, borderTopColor: colors.border, paddingBottom: bottomPad + 12 },
        ]}
      >
        {isOwner ? (
          <>
            <Pressable
              onPress={startBoostAds}
              disabled={!propertyBoostsReady || !boostStatus.canBoost || boostAdStep !== null}
              accessibilityRole="button"
              accessibilityLabel={
                boostStatus.canBoost ? "Boost property by watching two ads" : boostAvailabilityText
              }
              testID="boost-property-button"
              style={({ pressed }) => [
                styles.boostButton,
                {
                  backgroundColor: colors.primary,
                  opacity:
                    !propertyBoostsReady || !boostStatus.canBoost
                      ? 0.55
                      : pressed
                        ? 0.88
                        : 1,
                },
              ]}
            >
              <Feather name="trending-up" size={17} color="#fff" />
              <Text style={styles.boostButtonText}>Boost Property</Text>
            </Pressable>
            <Text
              style={[styles.boostAvailability, { color: colors.mutedForeground }]}
              accessibilityLiveRegion="polite"
              testID="boost-property-countdown"
            >
              {boostAvailabilityText}
            </Text>
          </>
        ) : (
          <>
            <Pressable
              onPress={handleCall}
              style={({ pressed }) => [
                styles.callBtn,
                { backgroundColor: colors.primary, opacity: pressed ? 0.9 : 1 },
              ]}
            >
              <Feather name="phone" size={16} color="#fff" />
              <Text style={styles.callBtnText}>{contactUnlocked ? "Call Owner" : "Unlock contact"}</Text>
            </Pressable>
            <Pressable
              onPress={handleWhatsApp}
              style={({ pressed }) => [
                styles.waBtn,
                { backgroundColor: "#25D366", opacity: pressed ? 0.9 : 1 },
              ]}
            >
              <Feather name="message-circle" size={16} color="#fff" />
              <Text style={styles.waBtnText}>{contactUnlocked ? "WhatsApp" : "Unlock contact"}</Text>
            </Pressable>
          </>
        )}
      </View>
      {isOwner && (
        <Modal
          visible={boostAdStep !== null}
          transparent
          animationType="fade"
          onRequestClose={cancelBoostAds}
        >
          <View style={styles.boostModalBackdrop}>
            <View
              style={[
                styles.boostModalCard,
                { backgroundColor: colors.card, borderColor: colors.border, maxWidth: viewportWidth - 36 },
              ]}
            >
              <View style={[styles.boostAdIcon, { backgroundColor: colors.primaryLight }]}>
                <Feather name="play" size={22} color={colors.primary} />
              </View>
              <Text style={[styles.boostModalEyebrow, { color: colors.primary }]}>
                Simulated ad {boostAdStep ?? 1} of 2
              </Text>
              <Text style={[styles.boostModalTitle, { color: colors.foreground }]}>
                Stay on this screen to finish
              </Text>
              <Text style={[styles.boostModalDescription, { color: colors.mutedForeground }]}>
                This timed preview simulates a rewarded ad. Both 30-second previews must finish before your property is boosted.
              </Text>
              <View style={[styles.boostProgressTrack, { backgroundColor: colors.border }]}>
                <View
                  style={[
                    styles.boostProgressFill,
                    {
                      backgroundColor: colors.primary,
                      width: `${Math.max(0, Math.min(100, ((30 - boostAdSecondsRemaining) / 30) * 100))}%`,
                    },
                  ]}
                />
              </View>
              <Text style={[styles.boostAdTimer, { color: colors.foreground }]}>
                {boostAdSecondsRemaining}s
              </Text>
              <Pressable
                onPress={cancelBoostAds}
                accessibilityRole="button"
                accessibilityLabel="Cancel property boost"
                testID="cancel-property-boost"
                style={styles.cancelBoostButton}
              >
                <Text style={[styles.cancelBoostText, { color: colors.mutedForeground }]}>
                  Cancel boost
                </Text>
              </Pressable>
            </View>
          </View>
        </Modal>
      )}
      {!isOwner && (
        <ContactUnlockModal
          visible={contactGateVisible}
          listingType="property"
          listingId={property.id}
          contactLabel={property.title}
          onClose={() => setContactGateVisible(false)}
        />
      )}
    </View>
  );
}

function formatBoostCountdown(milliseconds: number): string {
  const totalSeconds = Math.max(0, Math.ceil(milliseconds / 1000));
  const hours = Math.floor(totalSeconds / 3600).toString().padStart(2, "0");
  const minutes = Math.floor((totalSeconds % 3600) / 60).toString().padStart(2, "0");
  const seconds = (totalSeconds % 60).toString().padStart(2, "0");
  return `${hours}:${minutes}:${seconds}`;
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  errorView: { flex: 1, alignItems: "center", paddingHorizontal: 30, paddingTop: 100 },
  errorText: { fontSize: 18, fontWeight: "700", marginTop: 16, marginBottom: 20 },
  backBtn2: { paddingHorizontal: 24, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  imgContainer: { position: "relative" },
  imgScroll: { height: 280 },
  img: { width: "100%", height: 280 },
  overlayBtn: {
    position: "absolute",
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(0,0,0,0.45)",
    alignItems: "center",
    justifyContent: "center",
  },
  imagePressable: { height: "100%" },
  photoCountPill: {
    position: "absolute",
    right: 16,
    bottom: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 99,
    backgroundColor: "rgba(0,0,0,0.55)",
  },
  photoCountText: { color: "#fff", fontSize: 12, fontWeight: "700" },
  photoViewer: { flex: 1 },
  photoViewerPage: { alignItems: "center", justifyContent: "center" },
  photoViewerImage: { width: "100%", height: "100%" },
  photoViewerHeader: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
  },
  photoViewerClose: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  photoViewerCounter: { color: "#fff", fontSize: 14, fontWeight: "700" },
  content: { padding: 20 },
  priceRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
  },
  price: { fontSize: 26, fontWeight: "900" },
  shareBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  propTitle: { fontSize: 15, fontWeight: "500", marginBottom: 14 },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 20 },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
  },
  badgeText: { fontSize: 12, fontWeight: "600" },
  sectionTitle: { fontSize: 16, fontWeight: "800", marginBottom: 8, marginTop: 4 },
  desc: { fontSize: 14, lineHeight: 22, marginBottom: 20 },
  amenities: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 20 },
  amenityChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  amenityText: { fontSize: 11, fontWeight: "700" },
  ownerCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: 14,
    marginBottom: 20,
  },
  ownerAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  ownerAvatarText: { fontSize: 18, fontWeight: "800" },
  ownerName: { fontSize: 14, fontWeight: "700" },
  ownerSub: { fontSize: 12, marginTop: 2 },
  actionBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  ownerBoostBar: {
    flexDirection: "column",
    gap: 7,
  },
  boostButton: {
    width: "100%",
    height: 48,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  boostButtonText: { color: "#fff", fontSize: 14, fontWeight: "800" },
  boostAvailability: { textAlign: "center", fontSize: 11, fontWeight: "600" },
  boostModalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.62)",
    justifyContent: "center",
    alignItems: "center",
    padding: 18,
  },
  boostModalCard: {
    width: "100%",
    borderWidth: 1,
    borderRadius: 22,
    paddingHorizontal: 22,
    paddingTop: 26,
    paddingBottom: 18,
    alignItems: "center",
  },
  boostAdIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  boostModalEyebrow: { fontSize: 12, fontWeight: "800", textTransform: "uppercase" },
  boostModalTitle: { fontSize: 19, fontWeight: "900", textAlign: "center", marginTop: 8 },
  boostModalDescription: { fontSize: 13, lineHeight: 19, textAlign: "center", marginTop: 9 },
  boostProgressTrack: {
    width: "100%",
    height: 7,
    borderRadius: 4,
    overflow: "hidden",
    marginTop: 22,
  },
  boostProgressFill: { height: "100%", borderRadius: 4 },
  boostAdTimer: { fontSize: 26, fontWeight: "900", marginTop: 12 },
  cancelBoostButton: { marginTop: 12, paddingHorizontal: 16, paddingVertical: 10 },
  cancelBoostText: { fontSize: 13, fontWeight: "700" },
  callBtn: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  callBtnText: { color: "#fff", fontSize: 14, fontWeight: "800" },
  waBtn: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  waBtnText: { color: "#fff", fontSize: 14, fontWeight: "800" },
});
