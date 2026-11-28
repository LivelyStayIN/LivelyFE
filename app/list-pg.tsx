import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import {
  Alert,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useApp } from "@/context/AppContext";
import { useColors } from "@/hooks/useColors";
import { uploadPropertyImages } from "@/lib/livelyApi";
import {
  GenderType,
  PGListing,
  PG_CITIES,
  ROOM_TYPES,
  RoomType,
} from "@/data/pgListings";

const PG_AMENITIES = [
  "WiFi", "Meals", "AC", "Laundry", "Gym", "Parking",
  "CCTV", "Power Backup", "Washing Machine", "Fridge", "TV Lounge", "Lift",
];

const GENDER_OPTIONS: { label: string; value: GenderType }[] = [
  { label: "Boys", value: "boys" },
  { label: "Girls", value: "girls" },
  { label: "Unisex", value: "unisex" },
];

type ActiveTab = "list" | "myListings";

const STATUS_CONFIG = {
  available: { label: "Available", color: "#00C853", bg: "#E8F9EF" },
  full: { label: "Full", color: "#EF4444", bg: "#FEF2F2" },
};

export default function ListPGScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const {
    user,
    pgListings,
    pgListingsLoading,
    pgListingsError,
    addPGListing,
    deletePGListing,
    updatePGAvailability,
  } = useApp();
  const [activeTab, setActiveTab] = useState<ActiveTab>("list");
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [roomType, setRoomType] = useState<RoomType>("single");
  const [gender, setGender] = useState<GenderType>("unisex");
  const [selectedAmenities, setSelectedAmenities] = useState<string[]>([]);
  const [form, setForm] = useState({
    name: "",
    city: "",
    locality: "",
    price: "",
    description: "",
    ownerName: "",
    phone: "",
  });

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const tabBarHeight = Platform.OS === "web" ? 84 : 60 + insets.bottom;
  const myPgListings = pgListings.filter((listing) => listing.owner_id === user?.id);

  const update = (key: keyof typeof form, val: string) =>
    setForm((prev) => ({ ...prev, [key]: val }));

  const toggleAmenity = (a: string) =>
    setSelectedAmenities((prev) =>
      prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]
    );

  const pickImage = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(
        "Photos permission needed",
        "Please allow photo access to add a picture to your PG listing."
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.8,
    });

    if (!result.canceled && result.assets[0]?.uri) {
      setSelectedImage(result.assets[0].uri);
    }
  };

  const submit = async () => {
    if (!form.name || !form.city || !form.locality || !form.price || !form.phone || !form.ownerName) {
      Alert.alert("Missing fields", "Please fill all required fields.");
      return;
    }
    if (!user) {
      Alert.alert("Sign in required", "Sign in before creating or managing PG listings.", [
        { text: "Cancel", style: "cancel" },
        { text: "Sign in", onPress: () => router.push("/auth/login" as any) },
      ]);
      return;
    }

    const newPg: PGListing = {
      id: "",
      owner_id: user.id,
      name: form.name,
      city: form.city,
      locality: form.locality,
      price: parseInt(form.price) || 0,
      roomType,
      gender,
      amenities: selectedAmenities,
      available: true,
      image: selectedImage ?? "",
      owner_name: form.ownerName,
      contact_phone: form.phone,
      description: form.description,
    };
    setSaving(true);
    try {
      const uploadedImages = selectedImage
        ? await uploadPropertyImages([selectedImage], user.id)
        : [];
      await addPGListing({ ...newPg, image: uploadedImages[0] ?? "" });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setForm({ name: "", city: "", locality: "", price: "", description: "", ownerName: "", phone: "" });
      setSelectedAmenities([]);
      setSelectedImage(null);
      setRoomType("single");
      setGender("unisex");
      Alert.alert("Listed!", "Your PG has been listed successfully.", [
        { text: "View My PG Listings", onPress: () => setActiveTab("myListings") },
        { text: "OK" },
      ]);
    } catch (error) {
      Alert.alert(
        "Listing failed",
        error instanceof Error ? error.message : "The PG listing could not be saved."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (pg: PGListing) => {
    Alert.alert("Remove listing", `Remove "${pg.name}"?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: async () => {
          try {
            await deletePGListing(pg.id);
          } catch (error) {
            Alert.alert(
              "Remove failed",
              error instanceof Error ? error.message : "The PG listing could not be removed."
            );
          }
        },
      },
    ]);
  };

  const toggleAvailability = async (pg: PGListing) => {
    try {
      await updatePGAvailability(pg.id, !pg.available);
      Haptics.selectionAsync();
    } catch (error) {
      Alert.alert(
        "Update failed",
        error instanceof Error ? error.message : "The PG availability could not be updated."
      );
    }
  };

  const inputStyle = [
    styles.input,
    { backgroundColor: colors.card, borderColor: colors.border, color: colors.foreground },
  ];
  const labelStyle = [styles.label, { color: colors.foreground }];

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* ── Header ── */}
      <View style={[styles.header, { paddingTop: topPad + 10, backgroundColor: colors.background }]}>
        <View style={styles.titleRow}>
          <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={8}>
            <Feather name="arrow-left" size={22} color={colors.foreground} />
          </Pressable>
          <Text style={[styles.screenTitle, { color: colors.foreground }]}>PG Listing</Text>
        </View>

        {/* ── Tab Switcher ── */}
        <View style={[styles.tabBar, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Pressable
            onPress={() => { setActiveTab("list"); Haptics.selectionAsync(); }}
            style={[styles.tabBtn, activeTab === "list" && { backgroundColor: colors.primary }]}
          >
            <Feather name="plus-circle" size={14} color={activeTab === "list" ? "#fff" : colors.mutedForeground} />
            <Text style={[styles.tabText, { color: activeTab === "list" ? "#fff" : colors.mutedForeground }]}>
              List PG
            </Text>
          </Pressable>
          <Pressable
            onPress={() => { setActiveTab("myListings"); Haptics.selectionAsync(); }}
            style={[styles.tabBtn, activeTab === "myListings" && { backgroundColor: colors.primary }]}
          >
            <Feather name="briefcase" size={14} color={activeTab === "myListings" ? "#fff" : colors.mutedForeground} />
            <Text style={[styles.tabText, { color: activeTab === "myListings" ? "#fff" : colors.mutedForeground }]}>
              My PG Listings
            </Text>
            {myPgListings.length > 0 && (
              <View style={[styles.badge, { backgroundColor: activeTab === "myListings" ? "rgba(255,255,255,0.3)" : colors.primary }]}>
                <Text style={styles.badgeText}>{myPgListings.length}</Text>
              </View>
            )}
          </Pressable>
        </View>
      </View>

      {/* ══ PARTITION 1: List a PG ══ */}
      {activeTab === "list" && (
        <KeyboardAwareScrollView
          bottomOffset={20}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: tabBarHeight + 20, paddingTop: 8 }}
        >
          <View style={[styles.sectionCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.form}>

              {/* PG Name */}
              <View style={styles.fieldGroup}>
                <Text style={labelStyle}>PG / Hostel name *</Text>
                <TextInput
                  style={inputStyle}
                  placeholder="e.g. Comfort Stay PG"
                  placeholderTextColor={colors.mutedForeground}
                  value={form.name}
                  onChangeText={(v) => update("name", v)}
                />
              </View>

              {/* City + Locality */}
              <View style={styles.rowFields}>
                <View style={{ flex: 1 }}>
                  <Text style={labelStyle}>City *</Text>
                  <TextInput
                    style={inputStyle}
                    placeholder="Mumbai"
                    placeholderTextColor={colors.mutedForeground}
                    value={form.city}
                    onChangeText={(v) => update("city", v)}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={labelStyle}>Locality *</Text>
                  <TextInput
                    style={inputStyle}
                    placeholder="Andheri West"
                    placeholderTextColor={colors.mutedForeground}
                    value={form.locality}
                    onChangeText={(v) => update("locality", v)}
                  />
                </View>
              </View>

              {/* Price */}
              <View style={styles.fieldGroup}>
                <Text style={labelStyle}>Rent per month (₹) *</Text>
                <TextInput
                  style={inputStyle}
                  placeholder="8500"
                  placeholderTextColor={colors.mutedForeground}
                  keyboardType="numeric"
                  value={form.price}
                  onChangeText={(v) => update("price", v)}
                />
              </View>

              {/* Listing photo */}
              <View style={styles.fieldGroup}>
                <Text style={labelStyle}>PG photo</Text>
                {selectedImage ? (
                  <View style={[styles.photoPreview, { borderColor: colors.border }]}>
                    <Image source={{ uri: selectedImage }} style={styles.photoPreviewImage} />
                    <View style={styles.photoPreviewActions}>
                      <Pressable
                        onPress={pickImage}
                        style={[styles.photoAction, { backgroundColor: colors.primary }]}
                      >
                        <Feather name="refresh-cw" size={14} color="#fff" />
                        <Text style={styles.photoActionText}>Change</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => setSelectedImage(null)}
                        style={[styles.photoAction, { backgroundColor: colors.card }]}
                      >
                        <Feather name="trash-2" size={14} color={colors.destructive} />
                        <Text style={[styles.photoActionText, { color: colors.destructive }]}>
                          Remove
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                ) : (
                  <Pressable
                    onPress={pickImage}
                    style={({ pressed }) => [
                      styles.uploadPhoto,
                      {
                        backgroundColor: colors.background,
                        borderColor: colors.border,
                        opacity: pressed ? 0.75 : 1,
                      },
                    ]}
                  >
                    <View style={[styles.uploadIcon, { backgroundColor: colors.primaryLight }]}>
                      <Feather name="camera" size={22} color={colors.primary} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.uploadTitle, { color: colors.foreground }]}>
                        Add a photo
                      </Text>
                      <Text style={[styles.uploadSub, { color: colors.mutedForeground }]}>
                        Show renters what your PG looks like
                      </Text>
                    </View>
                    <Feather name="chevron-right" size={18} color={colors.mutedForeground} />
                  </Pressable>
                )}
              </View>

              {/* Room Type */}
              <Text style={[styles.groupLabel, { color: colors.foreground }]}>Room type</Text>
              <View style={styles.chipRow}>
                {ROOM_TYPES.map((r) => (
                  <Pressable
                    key={r.value}
                    onPress={() => setRoomType(r.value)}
                    style={[
                      styles.chip,
                      {
                        borderColor: roomType === r.value ? colors.primary : colors.border,
                        backgroundColor: roomType === r.value ? colors.primaryLight : colors.background,
                      },
                    ]}
                  >
                    <Text style={[styles.chipText, { color: roomType === r.value ? colors.primaryDark : colors.mutedForeground }]}>
                      {r.label}
                    </Text>
                  </Pressable>
                ))}
              </View>

              {/* Gender */}
              <Text style={[styles.groupLabel, { color: colors.foreground }]}>Suitable for</Text>
              <View style={styles.chipRow}>
                {GENDER_OPTIONS.map((g) => (
                  <Pressable
                    key={g.value}
                    onPress={() => setGender(g.value)}
                    style={[
                      styles.chip,
                      {
                        borderColor: gender === g.value ? colors.primary : colors.border,
                        backgroundColor: gender === g.value ? colors.primaryLight : colors.background,
                      },
                    ]}
                  >
                    <Text style={[styles.chipText, { color: gender === g.value ? colors.primaryDark : colors.mutedForeground }]}>
                      {g.label}
                    </Text>
                  </Pressable>
                ))}
              </View>

              {/* Amenities */}
              <Text style={[styles.groupLabel, { color: colors.foreground }]}>Amenities</Text>
              <View style={styles.amenityGrid}>
                {PG_AMENITIES.map((a) => (
                  <Pressable
                    key={a}
                    onPress={() => toggleAmenity(a)}
                    style={[
                      styles.amenityChip,
                      {
                        borderColor: selectedAmenities.includes(a) ? colors.primary : colors.border,
                        backgroundColor: selectedAmenities.includes(a) ? colors.primaryLight : colors.background,
                      },
                    ]}
                  >
                    <Text style={[styles.amenityText, { color: selectedAmenities.includes(a) ? colors.primaryDark : colors.mutedForeground }]}>
                      {a}
                    </Text>
                  </Pressable>
                ))}
              </View>

              {/* Description */}
              <View style={styles.fieldGroup}>
                <Text style={labelStyle}>Description</Text>
                <TextInput
                  style={[inputStyle, styles.textarea]}
                  placeholder="Describe your PG — meals, rules, nearby landmarks..."
                  placeholderTextColor={colors.mutedForeground}
                  multiline
                  numberOfLines={4}
                  textAlignVertical="top"
                  value={form.description}
                  onChangeText={(v) => update("description", v)}
                />
              </View>

              {/* Owner & Phone */}
              <View style={styles.rowFields}>
                <View style={{ flex: 1 }}>
                  <Text style={labelStyle}>Your name *</Text>
                  <TextInput
                    style={inputStyle}
                    placeholder="Rajesh Sharma"
                    placeholderTextColor={colors.mutedForeground}
                    value={form.ownerName}
                    onChangeText={(v) => update("ownerName", v)}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={labelStyle}>Phone *</Text>
                  <TextInput
                    style={inputStyle}
                    placeholder="+91 98765 43210"
                    placeholderTextColor={colors.mutedForeground}
                    keyboardType="phone-pad"
                    value={form.phone}
                    onChangeText={(v) => update("phone", v)}
                  />
                </View>
              </View>

              <Pressable
                onPress={submit}
                disabled={saving}
                style={({ pressed }) => [
                  styles.submitBtn,
                  { backgroundColor: colors.primary, opacity: saving || pressed ? 0.7 : 1 },
                ]}
              >
                <Feather name="check-circle" size={18} color="#fff" />
                <Text style={styles.submitText}>{saving ? "Saving..." : "Submit PG Listing"}</Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAwareScrollView>
      )}

      {/* ══ PARTITION 2: My PG Listings ══ */}
      {activeTab === "myListings" && (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: tabBarHeight + 20, paddingTop: 12 }}
        >
          {pgListingsError || pgListingsLoading || myPgListings.length === 0 ? (
            <View style={styles.emptyState}>
              <View style={[styles.emptyIconWrap, { backgroundColor: colors.primaryLight }]}>
                <Feather
                  name={pgListingsError ? "alert-circle" : pgListingsLoading ? "clock" : "home"}
                  size={36}
                  color={colors.primary}
                />
              </View>
              <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
                {pgListingsError
                  ? "PG listings unavailable"
                  : pgListingsLoading
                    ? "Loading your PG listings..."
                    : "No PG listings yet"}
              </Text>
              <Text style={[styles.emptySub, { color: colors.mutedForeground }]}>
                {pgListingsError ??
                  (pgListingsLoading ? "Please wait a moment." : 'Tap "List PG" to add your first PG listing')}
              </Text>
              {!pgListingsError && !pgListingsLoading && (
                <Pressable
                  onPress={() => { setActiveTab("list"); Haptics.selectionAsync(); }}
                  style={[styles.emptyAction, { backgroundColor: colors.primary }]}
                >
                  <Feather name="plus" size={16} color="#fff" />
                  <Text style={styles.emptyActionText}>List a PG</Text>
                </Pressable>
              )}
            </View>
          ) : (
            <View style={{ paddingHorizontal: 16, gap: 12 }}>
              {myPgListings.map((pg) => {
                const cfg = pg.available ? STATUS_CONFIG.available : STATUS_CONFIG.full;
                return (
                  <View
                    key={pg.id}
                    style={[styles.listingCard, { backgroundColor: colors.card, borderColor: colors.border }]}
                  >
                    <View style={styles.listingBody}>
                      <Image source={{ uri: pg.image }} style={styles.listingImage} />
                      {/* Status badge */}
                      <View style={[styles.statusBadge, { backgroundColor: cfg.bg }]}>
                        <View style={[styles.statusDot, { backgroundColor: cfg.color }]} />
                        <Text style={[styles.statusBadgeText, { color: cfg.color }]}>{cfg.label}</Text>
                      </View>

                      <Text style={[styles.listingCardTitle, { color: colors.foreground }]} numberOfLines={1}>
                        {pg.name}
                      </Text>
                      <Text style={[styles.listingCardMeta, { color: colors.mutedForeground }]}>
                        {pg.locality}, {pg.city} · {pg.roomType.charAt(0).toUpperCase() + pg.roomType.slice(1)} Sharing
                      </Text>

                      {/* Gender + Price row */}
                      <View style={styles.metaRow}>
                        <View style={[styles.genderBadge, {
                          backgroundColor:
                            pg.gender === "girls" ? "#FFF0F3" :
                            pg.gender === "boys" ? "#EFF6FF" : colors.primaryLight,
                        }]}>
                          <Text style={[styles.genderText, {
                            color:
                              pg.gender === "girls" ? "#E11D48" :
                              pg.gender === "boys" ? "#1D4ED8" : colors.primaryDark,
                          }]}>
                            {pg.gender.charAt(0).toUpperCase() + pg.gender.slice(1)}
                          </Text>
                        </View>
                        <Text style={[styles.listingCardPrice, { color: colors.primary }]}>
                          ₹{pg.price.toLocaleString("en-IN")}/mo
                        </Text>
                      </View>

                      {/* Amenities strip */}
                      {pg.amenities.length > 0 && (
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 6 }}>
                          {pg.amenities.map((a) => (
                            <View key={a} style={[styles.amenityPill, { borderColor: colors.border }]}>
                              <Text style={[styles.amenityPillText, { color: colors.mutedForeground }]}>{a}</Text>
                            </View>
                          ))}
                        </ScrollView>
                      )}

                      <View style={[styles.listingCardActions, { borderTopColor: colors.border }]}>
                        <Pressable
                          onPress={() => toggleAvailability(pg)}
                          style={[styles.cardActionBtn, { borderColor: pg.available ? colors.primary : colors.border, flex: 1 }]}
                        >
                          <Feather name={pg.available ? "toggle-right" : "toggle-left"} size={14} color={pg.available ? colors.primary : colors.mutedForeground} />
                          <Text style={[styles.cardActionText, { color: pg.available ? colors.primary : colors.mutedForeground }]}>
                            {pg.available ? "Mark Full" : "Mark Available"}
                          </Text>
                        </Pressable>
                        <Pressable
                          onPress={() => handleDelete(pg)}
                          style={[styles.cardActionBtn, { borderColor: "#EF4444", flex: 0, paddingHorizontal: 14 }]}
                        >
                          <Feather name="trash-2" size={14} color="#EF4444" />
                        </Pressable>
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    paddingHorizontal: 16,
    paddingBottom: 12,
    gap: 10,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  backBtn: {
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
  },
  screenTitle: {
    fontSize: 22,
    fontWeight: "800",
    marginBottom: 10,
  },
  tabBar: {
    flexDirection: "row",
    borderRadius: 12,
    padding: 4,
    gap: 4,
    borderWidth: 1,
  },
  tabBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingVertical: 8,
    borderRadius: 9,
  },
  tabText: { fontSize: 12, fontWeight: "700" },
  badge: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  badgeText: { color: "#fff", fontSize: 10, fontWeight: "800" },

  sectionCard: {
    marginHorizontal: 16,
    borderRadius: 16,
    borderWidth: 1,
    overflow: "hidden",
  },
  form: { padding: 16, gap: 0 },
  fieldGroup: { marginBottom: 14 },
  rowFields: { flexDirection: "row", gap: 10, marginBottom: 14 },
  label: { fontSize: 13, fontWeight: "700", marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    height: 44,
  },
  textarea: { height: 100, paddingTop: 10 },
  uploadPhoto: {
    minHeight: 76,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: "dashed",
  },
  uploadIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  uploadTitle: { fontSize: 14, fontWeight: "800" },
  uploadSub: { fontSize: 11, marginTop: 3 },
  photoPreview: {
    borderRadius: 12,
    overflow: "hidden",
    borderWidth: 1,
  },
  photoPreviewImage: { width: "100%", height: 170 },
  photoPreviewActions: {
    flexDirection: "row",
    gap: 8,
    padding: 8,
    backgroundColor: "rgba(0,0,0,0.04)",
  },
  photoAction: {
    flex: 1,
    minHeight: 34,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 5,
  },
  photoActionText: { color: "#fff", fontSize: 12, fontWeight: "700" },
  groupLabel: { fontSize: 13, fontWeight: "700", marginBottom: 8, marginTop: 4 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 14 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 99,
    borderWidth: 1.5,
  },
  chipText: { fontSize: 12, fontWeight: "700" },
  amenityGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 14 },
  amenityChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1.5,
  },
  amenityText: { fontSize: 12, fontWeight: "600" },
  submitBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 50,
    borderRadius: 14,
    marginTop: 8,
  },
  submitText: { color: "#fff", fontSize: 15, fontWeight: "800" },

  emptyState: { alignItems: "center", paddingVertical: 60, paddingHorizontal: 30 },
  emptyIconWrap: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  emptyTitle: { fontSize: 18, fontWeight: "800", marginBottom: 6 },
  emptySub: { fontSize: 13, textAlign: "center", lineHeight: 20, marginBottom: 20 },
  emptyAction: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
  },
  emptyActionText: { color: "#fff", fontSize: 14, fontWeight: "700" },

  listingCard: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: "hidden",
  },
  listingBody: { padding: 14 },
  listingImage: {
    width: "100%",
    height: 150,
    borderRadius: 10,
    marginBottom: 12,
  },
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    alignSelf: "flex-start",
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginBottom: 8,
  },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusBadgeText: { fontSize: 11, fontWeight: "700" },
  listingCardTitle: { fontSize: 16, fontWeight: "800", marginBottom: 2 },
  listingCardMeta: { fontSize: 12, marginBottom: 8 },
  metaRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 2 },
  genderBadge: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  genderText: { fontSize: 11, fontWeight: "700" },
  listingCardPrice: { fontSize: 15, fontWeight: "800" },
  amenityPill: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginRight: 6,
  },
  amenityPillText: { fontSize: 11 },
  listingCardActions: {
    flexDirection: "row",
    gap: 8,
    paddingTop: 10,
    marginTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  cardActionBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1.5,
  },
  cardActionText: { fontSize: 12, fontWeight: "700" },
});
