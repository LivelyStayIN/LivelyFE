import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
import {
  ActionSheetIOS,
  Alert,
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
import { AMENITIES_LIST, Property } from "@/data/properties";
import { useColors } from "@/hooks/useColors";
import { uploadPropertyImages } from "@/lib/livelyApi";

type ListType = "rent" | "sell";
type Furnishing = "Unfurnished" | "Semi Furnished" | "Fully Furnished";
type ActiveTab = "list" | "myListings";

const MAX_PHOTOS = 6;

const STATUS_CONFIG = {
  active: { label: "Active", color: "#00C853", bg: "#E8F9EF" },
  rented: { label: "Rented", color: "#1D4ED8", bg: "#EFF6FF" },
  sold:   { label: "Sold",   color: "#757575", bg: "#F5F5F5" },
};

export default function ListScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const {
    addProperty,
    updateProperty,
    properties,
    propertiesLoading,
    propertiesError,
    deleteProperty,
    updatePropertyStatus,
    user,
    getListingContact,
  } = useApp();
  const { tab, editId } = useLocalSearchParams<{ tab?: string; editId?: string }>();

  const [activeTab, setActiveTab] = useState<ActiveTab>(
    editId ? "list" : tab === "myListings" ? "myListings" : "list"
  );

  const [listType, setListType] = useState<ListType>("rent");
  const [furnishing, setFurnishing] = useState<Furnishing>("Unfurnished");
  const [selectedAmenities, setSelectedAmenities] = useState<string[]>([]);
  const [photos, setPhotos] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    title: "",
    city: "",
    locality: "",
    bhk: "",
    area: "",
    price: "",
    description: "",
    phone: "",
  });
  const initializedEditId = useRef<string | null>(null);
  const editingProperty = editId
    ? properties.find((property) => property.id === editId && property.owner_id === user?.id)
    : undefined;

  useEffect(() => {
    if (!editId) {
      initializedEditId.current = null;
      return;
    }
    if (initializedEditId.current === editId) return;

    const property = properties.find(
      (candidate) => candidate.id === editId && candidate.owner_id === user?.id
    );
    if (!property) return;

    initializedEditId.current = editId;
    setActiveTab("list");
    setListType(property.listing_type === "rent" ? "rent" : "sell");
    setFurnishing(property.furnishing);
    setSelectedAmenities(property.amenities ?? []);
    setPhotos([property.image, ...(property.extra_images ?? [])].filter(Boolean).slice(0, MAX_PHOTOS));
    setForm({
      title: property.title,
      city: property.city,
      locality: property.locality,
      bhk: String(property.bhk),
      area: String(property.area_sqft),
      price: String(property.price),
      description: property.description ?? "",
      phone: "",
    });
    void getListingContact("property", property.id)
      .then((phone) => {
        setForm((current) =>
          initializedEditId.current === editId ? { ...current, phone } : current
        );
      })
      .catch((error: unknown) => {
        Alert.alert(
          "Contact unavailable",
          error instanceof Error ? error.message : "Could not load this listing's phone number."
        );
      });
  }, [editId, properties, user?.id, getListingContact]);

  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "rented" | "sold">("all");

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const tabBarHeight = Platform.OS === "web" ? 84 : 60 + insets.bottom;

  const myListings = properties.filter((p) => p.owner_id === user?.id);
  const filteredListings =
    statusFilter === "all" ? myListings : myListings.filter((p) => (p.status ?? "active") === statusFilter);

  const toggleAmenity = (a: string) =>
    setSelectedAmenities((prev) =>
      prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]
    );

  const update = (key: keyof typeof form, val: string) =>
    setForm((prev) => ({ ...prev, [key]: val }));

  const removePhoto = (uri: string) => {
    setPhotos((prev) => prev.filter((p) => p !== uri));
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const pickFromLibrary = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("Permission needed", "Please allow access to your photo library.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsMultipleSelection: true,
      selectionLimit: MAX_PHOTOS - photos.length,
      quality: 0.8,
    });
    if (!result.canceled) {
      setPhotos((prev) => [...prev, ...result.assets.map((a) => a.uri)].slice(0, MAX_PHOTOS));
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  };

  const takePhoto = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("Permission needed", "Please allow access to your camera.");
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ quality: 0.8 });
    if (!result.canceled) {
      setPhotos((prev) => [...prev, result.assets[0].uri].slice(0, MAX_PHOTOS));
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  };

  const addPhoto = () => {
    if (photos.length >= MAX_PHOTOS) {
      Alert.alert("Max photos", `You can add up to ${MAX_PHOTOS} photos.`);
      return;
    }
    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions(
        { options: ["Cancel", "Take Photo", "Choose from Library"], cancelButtonIndex: 0 },
        (i) => { if (i === 1) takePhoto(); else if (i === 2) pickFromLibrary(); }
      );
    } else {
      Alert.alert("Add photo", "Choose a source", [
        { text: "Camera", onPress: takePhoto },
        { text: "Photo Library", onPress: pickFromLibrary },
        { text: "Cancel", style: "cancel" },
      ]);
    }
  };

  const submit = async () => {
    if (
      !form.title.trim() ||
      !form.city.trim() ||
      !form.locality.trim() ||
      !form.bhk.trim() ||
      !form.price.trim() ||
      !form.phone.trim()
    ) {
      Alert.alert("Missing fields", "Please fill in all required fields.");
      return;
    }
    if (editId && !editingProperty) {
      Alert.alert("Listing unavailable", "This property can no longer be edited.");
      router.back();
      return;
    }
    if (!user) {
      Alert.alert("Sign in required", "Sign in before creating or managing property listings.", [
        { text: "Cancel", style: "cancel" },
        { text: "Sign in", onPress: () => router.push("/auth/login" as any) },
      ]);
      return;
    }

    const city = form.city.trim();
    const locality = form.locality.trim();
    const updatedProperty: Property = {
      ...(editingProperty ?? {}),
      id: editingProperty?.id ?? "",
      owner_id: user.id,
      title: form.title.trim(),
      listing_type: listType,
      city,
      locality,
      bhk: parseInt(form.bhk) || 1,
      price: parseInt(form.price) || 0,
      area_sqft: parseInt(form.area) || 0,
      furnishing,
      amenities: selectedAmenities,
      description: form.description.trim(),
      contact_phone: form.phone.trim(),
      owner_name: editingProperty?.owner_name ?? user.name,
      image: photos[0] ?? "",
      extra_images: photos.slice(1),
      status: editingProperty?.status ?? "active",
    };

    setSaving(true);
    try {
      const uploadedPhotos = await uploadPropertyImages(photos, user.id);
      const propertyToSave = {
        ...updatedProperty,
        image: uploadedPhotos[0] ?? updatedProperty.image,
        extra_images: uploadedPhotos.slice(1),
      };

      if (editingProperty) {
        await updateProperty(propertyToSave);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        router.replace({
          pathname: "/property/[id]",
          params: { id: propertyToSave.id, returnTo: "manage" },
        } as any);
        return;
      }

      await addProperty(propertyToSave);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setForm({ title: "", city: "", locality: "", bhk: "", area: "", price: "", description: "", phone: "" });
      setSelectedAmenities([]);
      setPhotos([]);
      Alert.alert("Listed!", "Your property has been listed successfully.", [
        { text: "View My Listings", onPress: () => setActiveTab("myListings") },
        { text: "OK" },
      ]);
    } catch (error) {
      Alert.alert(
        editingProperty ? "Update failed" : "Listing failed",
        error instanceof Error ? error.message : "Your property could not be saved. Please try again."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (prop: Property) => {
    Alert.alert("Delete listing", `Remove "${prop.title}"?`, [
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
    ]);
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
    Alert.alert("Update status", `Current: ${STATUS_CONFIG[current].label}`, [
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
    ]);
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
          <Pressable
            onPress={() => router.back()}
            style={styles.backBtn}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Feather name="arrow-left" size={22} color={colors.foreground} />
          </Pressable>
          <Text style={[styles.screenTitle, { color: colors.foreground }]}>
            {editId ? "Edit Property" : "List & Manage"}
          </Text>
        </View>

        {/* ── Tab Switcher ── */}
        <View style={[styles.tabBar, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Pressable
            onPress={() => { setActiveTab("list"); Haptics.selectionAsync(); }}
            style={[
              styles.tabBtn,
              activeTab === "list" && { backgroundColor: colors.primary },
            ]}
          >
            <Feather
              name="plus-circle"
              size={14}
              color={activeTab === "list" ? "#fff" : colors.mutedForeground}
            />
            <Text
              style={[
                styles.tabText,
                { color: activeTab === "list" ? "#fff" : colors.mutedForeground },
              ]}
            >
              {editId ? "Edit Property" : "List Property"}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => { setActiveTab("myListings"); Haptics.selectionAsync(); }}
            style={[
              styles.tabBtn,
              activeTab === "myListings" && { backgroundColor: colors.primary },
            ]}
          >
            <Feather
              name="briefcase"
              size={14}
              color={activeTab === "myListings" ? "#fff" : colors.mutedForeground}
            />
            <Text
              style={[
                styles.tabText,
                { color: activeTab === "myListings" ? "#fff" : colors.mutedForeground },
              ]}
            >
              My Listings
            </Text>
            {myListings.length > 0 && (
              <View
                style={[
                  styles.badge,
                  {
                    backgroundColor:
                      activeTab === "myListings" ? "rgba(255,255,255,0.3)" : colors.primary,
                  },
                ]}
              >
                <Text style={styles.badgeText}>{myListings.length}</Text>
              </View>
            )}
          </Pressable>
        </View>
      </View>

      {/* ══ PARTITION 1: List a Property ══ */}
      {activeTab === "list" && (
        <KeyboardAwareScrollView
          bottomOffset={20}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: tabBarHeight + 20, paddingTop: 8 }}
        >
          <View style={[styles.sectionCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            {/* Rent / Buy toggle */}
            <View style={[styles.toggle, { backgroundColor: colors.background }]}>
              {(["rent", "sell"] as const).map((t) => (
                <Pressable
                  key={t}
                  onPress={() => setListType(t)}
                  style={[
                    styles.toggleBtn,
                    listType === t && {
                      backgroundColor: colors.primary,
                      shadowColor: colors.primary,
                      shadowOpacity: 0.3,
                      shadowRadius: 6,
                      shadowOffset: { width: 0, height: 2 },
                      elevation: 3,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.toggleText,
                      { color: listType === t ? "#fff" : colors.mutedForeground },
                    ]}
                  >
                    {t === "rent" ? "For Rent" : "For Sale"}
                  </Text>
                </Pressable>
              ))}
            </View>

            <View style={styles.form}>
              <View style={styles.fieldGroup}>
                <Text style={labelStyle}>Property title *</Text>
                <TextInput
                  style={inputStyle}
                  placeholder="e.g. Spacious 2BHK with Balcony"
                  placeholderTextColor={colors.mutedForeground}
                  value={form.title}
                  onChangeText={(v) => update("title", v)}
                />
              </View>

              <View style={styles.rowFields}>
                <View style={{ flex: 1 }}>
                  <Text style={labelStyle}>City *</Text>
                  <TextInput style={inputStyle} placeholder="Mumbai" placeholderTextColor={colors.mutedForeground} value={form.city} onChangeText={(v) => update("city", v)} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={labelStyle}>Locality *</Text>
                  <TextInput style={inputStyle} placeholder="Powai" placeholderTextColor={colors.mutedForeground} value={form.locality} onChangeText={(v) => update("locality", v)} />
                </View>
              </View>

              <View style={styles.rowFields}>
                <View style={{ flex: 1 }}>
                  <Text style={labelStyle}>BHK *</Text>
                  <TextInput style={inputStyle} placeholder="2" placeholderTextColor={colors.mutedForeground} keyboardType="numeric" value={form.bhk} onChangeText={(v) => update("bhk", v)} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={labelStyle}>Area (sqft)</Text>
                  <TextInput style={inputStyle} placeholder="1100" placeholderTextColor={colors.mutedForeground} keyboardType="numeric" value={form.area} onChangeText={(v) => update("area", v)} />
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <Text style={labelStyle}>Price (₹) *</Text>
                <TextInput style={inputStyle} placeholder={listType === "rent" ? "55000" : "5500000"} placeholderTextColor={colors.mutedForeground} keyboardType="numeric" value={form.price} onChangeText={(v) => update("price", v)} />
              </View>

              <Text style={[styles.groupLabel, { color: colors.foreground }]}>Furnishing</Text>
              <View style={styles.chipRow}>
                {(["Unfurnished", "Semi Furnished", "Fully Furnished"] as Furnishing[]).map((f) => (
                  <Pressable key={f} onPress={() => setFurnishing(f)} style={[styles.chip, { borderColor: furnishing === f ? colors.primary : colors.border, backgroundColor: furnishing === f ? colors.primaryLight : colors.background }]}>
                    <Text style={[styles.chipText, { color: furnishing === f ? colors.primaryDark : colors.mutedForeground }]}>
                      {f === "Semi Furnished" ? "Semi" : f === "Fully Furnished" ? "Fully" : "None"}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <Text style={[styles.groupLabel, { color: colors.foreground }]}>Amenities</Text>
              <View style={styles.amenityGrid}>
                {AMENITIES_LIST.map((a) => (
                  <Pressable key={a} onPress={() => toggleAmenity(a)} style={[styles.amenityChip, { borderColor: selectedAmenities.includes(a) ? colors.primary : colors.border, backgroundColor: selectedAmenities.includes(a) ? colors.primaryLight : colors.background }]}>
                    <Text style={[styles.amenityText, { color: selectedAmenities.includes(a) ? colors.primaryDark : colors.mutedForeground }]}>{a}</Text>
                  </Pressable>
                ))}
              </View>

              <View style={styles.fieldGroup}>
                <Text style={labelStyle}>Description</Text>
                <TextInput style={[inputStyle, styles.textarea]} placeholder="Describe your property..." placeholderTextColor={colors.mutedForeground} multiline numberOfLines={4} textAlignVertical="top" value={form.description} onChangeText={(v) => update("description", v)} />
              </View>

              <Text style={[styles.groupLabel, { color: colors.foreground }]}>
                Photos{" "}
                <Text style={{ color: colors.mutedForeground, fontWeight: "400", fontSize: 12 }}>
                  ({photos.length}/{MAX_PHOTOS})
                </Text>
              </Text>
              <Text style={[styles.photoHint, { color: colors.mutedForeground }]}>
                First photo will be the cover.
              </Text>
              <View style={styles.photoGrid}>
                {photos.map((uri, idx) => (
                  <View key={uri} style={[styles.photoThumb, { borderColor: colors.border }]}>
                    <Image source={{ uri }} style={styles.photoImg} contentFit="cover" />
                    {idx === 0 && (
                      <View style={[styles.coverBadge, { backgroundColor: colors.primary }]}>
                        <Text style={styles.coverText}>Cover</Text>
                      </View>
                    )}
                    <Pressable onPress={() => removePhoto(uri)} style={styles.removeBtn} hitSlop={6}>
                      <View style={styles.removeBtnInner}>
                        <Feather name="x" size={12} color="#fff" />
                      </View>
                    </Pressable>
                  </View>
                ))}
                {photos.length < MAX_PHOTOS && (
                  <Pressable onPress={addPhoto} style={({ pressed }) => [styles.addPhotoBtn, { borderColor: colors.primary, backgroundColor: pressed ? colors.primaryLight : colors.background }]}>
                    <Feather name="camera" size={20} color={colors.primary} />
                    <Text style={[styles.addPhotoText, { color: colors.primary }]}>
                      {photos.length === 0 ? "Add photos" : "Add more"}
                    </Text>
                  </Pressable>
                )}
              </View>

              <View style={styles.fieldGroup}>
                <Text style={labelStyle}>Contact Phone *</Text>
                <TextInput style={inputStyle} placeholder="+91 98765 43210" placeholderTextColor={colors.mutedForeground} keyboardType="phone-pad" value={form.phone} onChangeText={(v) => update("phone", v)} />
              </View>

              <Pressable
                onPress={submit}
                disabled={saving}
                style={({ pressed }) => [
                  styles.submitBtn,
                  { backgroundColor: colors.primary, opacity: saving || pressed ? 0.7 : 1 },
                ]}
                accessibilityRole="button"
                accessibilityLabel={editId ? "Save property changes" : "Submit listing"}
              >
                <Feather name={editId ? "save" : "check-circle"} size={18} color="#fff" />
                <Text style={styles.submitText}>
                  {saving ? "Saving..." : editId ? "Save Changes" : "Submit Listing"}
                </Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAwareScrollView>
      )}

      {/* ══ PARTITION 2: My Listings ══ */}
      {activeTab === "myListings" && (
        <View style={{ flex: 1 }}>
          {/* Status filter — segmented control */}
          <View style={[styles.segmentWrap, { borderBottomColor: colors.border }]}>
            <View style={[styles.segmentTrack, { backgroundColor: colors.card, borderColor: colors.border }]}>
              {(["all", "active", "rented", "sold"] as const).map((f) => {
                const isActive = statusFilter === f;
                const count = f === "all"
                  ? myListings.length
                  : myListings.filter((p) => (p.status ?? "active") === f).length;
                return (
                  <Pressable
                    key={f}
                    onPress={() => { setStatusFilter(f); Haptics.selectionAsync(); }}
                    style={[
                      styles.segmentBtn,
                      isActive && { backgroundColor: colors.primary, shadowColor: colors.primary, shadowOpacity: 0.25, shadowRadius: 4, shadowOffset: { width: 0, height: 1 }, elevation: 2 },
                    ]}
                  >
                    {f !== "all" && (
                      <View style={[styles.segDot, { backgroundColor: isActive ? "rgba(255,255,255,0.8)" : STATUS_CONFIG[f].color }]} />
                    )}
                    <Text style={[styles.segLabel, { color: isActive ? "#fff" : colors.mutedForeground }]}>
                      {f === "all" ? "All" : STATUS_CONFIG[f].label}
                    </Text>
                    <View style={[styles.segCount, { backgroundColor: isActive ? "rgba(255,255,255,0.25)" : colors.background }]}>
                      <Text style={[styles.segCountText, { color: isActive ? "#fff" : colors.mutedForeground }]}>{count}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: tabBarHeight + 20, paddingTop: 4 }}
          >
            {filteredListings.length === 0 ? (
              <View style={styles.emptyState}>
                <View style={[styles.emptyIconWrap, { backgroundColor: colors.primaryLight }]}>
                  <Feather name="home" size={36} color={colors.primary} />
                </View>
                <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
                  {propertiesError
                    ? "Listings unavailable"
                    : propertiesLoading
                      ? "Loading your listings..."
                      : myListings.length === 0
                        ? "No listings yet"
                        : "No results"}
                </Text>
                <Text style={[styles.emptySub, { color: colors.mutedForeground }]}>
                  {propertiesError ??
                    (propertiesLoading
                      ? "Please wait a moment."
                      : myListings.length === 0
                        ? "Tap List Property to add your first property"
                        : `No properties with status "${statusFilter}"`)}
                </Text>
                {!propertiesError && !propertiesLoading && myListings.length === 0 && (
                  <Pressable
                    onPress={() => { setActiveTab("list"); Haptics.selectionAsync(); }}
                    style={[styles.emptyAction, { backgroundColor: colors.primary }]}
                  >
                    <Feather name="plus" size={16} color="#fff" />
                    <Text style={styles.emptyActionText}>List a Property</Text>
                  </Pressable>
                )}
              </View>
            ) : (
              <View style={{ paddingHorizontal: 16, gap: 12, paddingTop: 4 }}>
                {filteredListings.map((prop) => {
                  const status = prop.status ?? "active";
                  const cfg = STATUS_CONFIG[status];
                  return (
                    <View
                      key={prop.id}
                      style={[styles.listingCard, { backgroundColor: colors.card, borderColor: colors.border }]}
                    >
                      <Pressable
                        onPress={() =>
                          router.push({
                            pathname: "/property/[id]",
                            params: { id: prop.id, returnTo: "manage" },
                          } as any)
                        }
                        style={styles.listingImagePressable}
                        accessibilityRole="button"
                        accessibilityLabel={`View ${prop.title}`}
                        testID={`view-listing-image-${prop.id}`}
                      >
                        <Image
                          source={{ uri: prop.image }}
                          style={styles.listingImage}
                          contentFit="cover"
                        />
                      </Pressable>

                      <View style={styles.listingBody}>
                        <Pressable
                          onPress={() =>
                            router.push({
                              pathname: "/property/[id]",
                              params: { id: prop.id, returnTo: "manage" },
                            } as any)
                          }
                          accessibilityRole="button"
                          accessibilityLabel={`View details for ${prop.title}`}
                          testID={`view-listing-details-${prop.id}`}
                        >
                          <View style={[styles.statusBadge, { backgroundColor: cfg.bg }]}>
                            <View style={[styles.statusDot, { backgroundColor: cfg.color }]} />
                            <Text style={[styles.statusBadgeText, { color: cfg.color }]}>{cfg.label}</Text>
                          </View>

                          <Text style={[styles.listingCardTitle, { color: colors.foreground }]} numberOfLines={2}>
                            {prop.title}
                          </Text>
                          <Text style={[styles.listingCardMeta, { color: colors.mutedForeground }]}>
                            {prop.locality}, {prop.city} · {prop.bhk} BHK
                          </Text>
                          <Text style={[styles.listingCardPrice, { color: colors.primary }]}>
                            ₹{prop.price.toLocaleString("en-IN")}
                            {prop.listing_type === "rent" ? "/mo" : ""}
                            <Text style={[styles.listingCardType, { color: colors.mutedForeground }]}>
                              {" "}· {prop.listing_type === "rent" ? "Rent" : "Sale"}
                            </Text>
                          </Text>
                        </Pressable>

                        <View style={[styles.listingCardActions, { borderTopColor: colors.border }]}>
                          <Pressable
                            onPress={() =>
                              router.push({
                                pathname: "/(tabs)/list",
                                params: { editId: prop.id },
                              } as any)
                            }
                            style={[styles.cardActionBtn, { borderColor: colors.border, flex: 1 }]}
                            accessibilityRole="button"
                            accessibilityLabel={`Edit ${prop.title}`}
                            testID={`edit-listing-${prop.id}`}
                          >
                            <Feather name="edit-2" size={14} color={colors.foreground} />
                            <Text style={[styles.cardActionText, { color: colors.foreground }]}>Edit</Text>
                          </Pressable>
                          <Pressable
                            onPress={() => handleStatusChange(prop)}
                            style={[styles.cardActionBtn, { borderColor: colors.primary, flex: 1 }]}
                          >
                            <Feather name="activity" size={14} color={colors.primary} />
                            <Text style={[styles.cardActionText, { color: colors.primary }]}>Status</Text>
                          </Pressable>
                          <Pressable
                            onPress={() => handleDelete(prop)}
                            style={[styles.cardActionBtn, { borderColor: colors.destructive, flex: 1 }]}
                          >
                            <Feather name="trash-2" size={14} color={colors.destructive} />
                            <Text style={[styles.cardActionText, { color: colors.destructive }]}>Delete</Text>
                          </Pressable>
                        </View>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

const THUMB_SIZE = 88;

const styles = StyleSheet.create({
  container: { flex: 1 },

  header: {
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 8,
  },
  backBtn: {
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
  },
  screenTitle: { fontSize: 24, fontWeight: "900" },

  tabBar: {
    flexDirection: "row",
    borderRadius: 12,
    borderWidth: 1,
    padding: 3,
    gap: 3,
  },
  tabBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 8,
    borderRadius: 9,
  },
  tabText: { fontSize: 13, fontWeight: "700" },
  badge: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  badgeText: { fontSize: 11, fontWeight: "800", color: "#fff" },

  sectionCard: {
    marginHorizontal: 16,
    marginBottom: 16,
    borderRadius: 18,
    borderWidth: 1,
    overflow: "hidden",
  },

  toggle: {
    flexDirection: "row",
    margin: 12,
    marginBottom: 0,
    borderRadius: 10,
    padding: 3,
    gap: 3,
  },
  toggleBtn: {
    flex: 1,
    height: 36,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  toggleText: { fontSize: 13, fontWeight: "800" },

  form: { padding: 12 },
  fieldGroup: { marginBottom: 10 },
  rowFields: { flexDirection: "row", gap: 8, marginBottom: 10 },
  label: { fontSize: 12, fontWeight: "700", marginBottom: 4 },
  input: {
    height: 40,
    borderRadius: 9,
    borderWidth: 1.5,
    paddingHorizontal: 10,
    fontSize: 13,
  },
  textarea: { height: 76, paddingTop: 8 },
  groupLabel: { fontSize: 13, fontWeight: "800", marginBottom: 6 },

  chipRow: { flexDirection: "row", gap: 7, marginBottom: 10 },
  chip: {
    flex: 1,
    height: 34,
    borderRadius: 9,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  chipText: { fontSize: 12, fontWeight: "700" },
  amenityGrid: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 10 },
  amenityChip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, borderWidth: 1.5 },
  amenityText: { fontSize: 11, fontWeight: "700" },

  photoHint: { fontSize: 11, marginBottom: 8, marginTop: -2 },
  photoGrid: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginBottom: 10 },
  photoThumb: {
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: 10,
    borderWidth: 1,
    overflow: "hidden",
  },
  photoImg: { width: "100%", height: "100%" },
  coverBadge: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    paddingVertical: 2,
    alignItems: "center",
  },
  coverText: { fontSize: 9, fontWeight: "800", color: "#fff" },
  removeBtn: { position: "absolute", top: 4, right: 4 },
  removeBtnInner: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: "rgba(0,0,0,0.55)",
    alignItems: "center",
    justifyContent: "center",
  },
  addPhotoBtn: {
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: 10,
    borderWidth: 1.5,
    borderStyle: "dashed",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  addPhotoText: { fontSize: 10, fontWeight: "700" },

  submitBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 46,
    borderRadius: 12,
    marginTop: 4,
  },
  submitText: { fontSize: 15, fontWeight: "800", color: "#fff" },

  segmentWrap: {
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  segmentTrack: {
    flexDirection: "row",
    borderRadius: 12,
    borderWidth: 1,
    padding: 3,
    gap: 2,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingVertical: 7,
    borderRadius: 9,
  },
  segDot: { width: 6, height: 6, borderRadius: 3 },
  segLabel: { fontSize: 12, fontWeight: "700" },
  segCount: {
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 3,
  },
  segCountText: { fontSize: 10, fontWeight: "800" },

  emptyState: {
    alignItems: "center",
    paddingTop: 60,
    paddingHorizontal: 32,
    gap: 12,
  },
  emptyIconWrap: {
    width: 72,
    height: 72,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: { fontSize: 18, fontWeight: "800", textAlign: "center" },
  emptySub: { fontSize: 14, textAlign: "center", lineHeight: 20 },
  emptyAction: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
    marginTop: 8,
  },
  emptyActionText: { fontSize: 14, fontWeight: "800", color: "#fff" },

  listingCard: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: "hidden",
  },
  listingImagePressable: { width: "100%" },
  listingImage: {
    width: "100%",
    height: 160,
  },
  listingBody: { padding: 14 },
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    marginBottom: 8,
  },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  statusBadgeText: { fontSize: 12, fontWeight: "700" },
  listingCardTitle: { fontSize: 15, fontWeight: "800", marginBottom: 3 },
  listingCardMeta: { fontSize: 12, marginBottom: 4 },
  listingCardPrice: { fontSize: 16, fontWeight: "900", marginBottom: 12 },
  listingCardType: { fontSize: 13, fontWeight: "500" },
  listingCardActions: {
    flexDirection: "row",
    gap: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 12,
  },
  cardActionBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1.5,
  },
  cardActionText: { fontSize: 12, fontWeight: "700" },
});
