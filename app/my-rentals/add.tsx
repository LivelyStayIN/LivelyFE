import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import {
  Alert,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { RentalProperty, useApp } from "@/context/AppContext";
import { useColors } from "@/hooks/useColors";

export default function AddRentalScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { addRental } = useApp();

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;

  const [form, setForm] = useState({
    societyName: "",
    flatNumber: "",
    address: "",
    city: "",
    moveInDate: "",
    moveOutDate: "",
    monthlyRent: "",
    securityDeposit: "",
    ownerName: "",
    ownerPhone: "",
    ownerEmail: "",
    notes: "",
  });

  const update = (key: keyof typeof form, val: string) =>
    setForm((prev) => ({ ...prev, [key]: val }));

  const submit = async () => {
    if (
      !form.societyName ||
      !form.flatNumber ||
      !form.address ||
      !form.city ||
      !form.moveInDate ||
      !form.monthlyRent ||
      !form.ownerName ||
      !form.ownerPhone
    ) {
      Alert.alert("Missing fields", "Please fill in all required (*) fields.");
      return;
    }

    const rental: RentalProperty = {
      id: `rental_${Date.now()}`,
      societyName: form.societyName,
      flatNumber: form.flatNumber,
      address: form.address,
      city: form.city,
      moveInDate: form.moveInDate,
      moveOutDate: form.moveOutDate || undefined,
      monthlyRent: parseInt(form.monthlyRent) || 0,
      securityDeposit: form.securityDeposit ? parseInt(form.securityDeposit) : undefined,
      ownerName: form.ownerName,
      ownerPhone: form.ownerPhone,
      ownerEmail: form.ownerEmail || undefined,
      notes: form.notes || undefined,
      createdAt: new Date().toISOString(),
    };

    await addRental(rental);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    router.back();
  };

  const inputStyle = [
    styles.input,
    { backgroundColor: colors.card, borderColor: colors.border, color: colors.foreground },
  ];
  const label = (text: string, required = false) => (
    <Text style={[styles.label, { color: colors.foreground }]}>
      {text}
      {required && <Text style={{ color: colors.primary }}> *</Text>}
    </Text>
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <KeyboardAwareScrollView
        bottomOffset={20}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: bottomPad + 20 }}
      >
        <View style={[styles.header, { paddingTop: topPad + 10 }]}>
          <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={12}>
            <Feather name="arrow-left" size={20} color={colors.foreground} />
          </Pressable>
          <View>
            <Text style={[styles.title, { color: colors.foreground }]}>Add Rental Property</Text>
            <Text style={[styles.sub, { color: colors.mutedForeground }]}>
              Store your rental details for easy reference
            </Text>
          </View>
        </View>

        <View style={styles.form}>
          {/* Property Details */}
          <Text style={[styles.section, { color: colors.foreground }]}>Property Details</Text>

          <View style={styles.field}>
            {label("Society / Building Name", true)}
            <TextInput
              style={inputStyle}
              placeholder="e.g. Lodha Palava"
              placeholderTextColor={colors.mutedForeground}
              value={form.societyName}
              onChangeText={(v) => update("societyName", v)}
            />
          </View>

          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              {label("Flat / Door No.", true)}
              <TextInput
                style={inputStyle}
                placeholder="B-402"
                placeholderTextColor={colors.mutedForeground}
                value={form.flatNumber}
                onChangeText={(v) => update("flatNumber", v)}
              />
            </View>
            <View style={{ flex: 1 }}>
              {label("City", true)}
              <TextInput
                style={inputStyle}
                placeholder="Mumbai"
                placeholderTextColor={colors.mutedForeground}
                value={form.city}
                onChangeText={(v) => update("city", v)}
              />
            </View>
          </View>

          <View style={styles.field}>
            {label("Full Address", true)}
            <TextInput
              style={[inputStyle, styles.textarea]}
              placeholder="Street, Area, Landmark..."
              placeholderTextColor={colors.mutedForeground}
              multiline
              numberOfLines={3}
              textAlignVertical="top"
              value={form.address}
              onChangeText={(v) => update("address", v)}
            />
          </View>

          {/* Tenancy Dates */}
          <Text style={[styles.section, { color: colors.foreground }]}>Tenancy Period</Text>

          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              {label("Move-in Date", true)}
              <TextInput
                style={inputStyle}
                placeholder="01/06/2025"
                placeholderTextColor={colors.mutedForeground}
                keyboardType="numeric"
                value={form.moveInDate}
                onChangeText={(v) => update("moveInDate", v)}
              />
            </View>
            <View style={{ flex: 1 }}>
              {label("Move-out Date")}
              <TextInput
                style={inputStyle}
                placeholder="31/05/2026"
                placeholderTextColor={colors.mutedForeground}
                keyboardType="numeric"
                value={form.moveOutDate}
                onChangeText={(v) => update("moveOutDate", v)}
              />
            </View>
          </View>

          {/* Financials */}
          <Text style={[styles.section, { color: colors.foreground }]}>Financials</Text>

          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              {label("Monthly Rent (₹)", true)}
              <TextInput
                style={inputStyle}
                placeholder="25000"
                placeholderTextColor={colors.mutedForeground}
                keyboardType="numeric"
                value={form.monthlyRent}
                onChangeText={(v) => update("monthlyRent", v)}
              />
            </View>
            <View style={{ flex: 1 }}>
              {label("Security Deposit (₹)")}
              <TextInput
                style={inputStyle}
                placeholder="75000"
                placeholderTextColor={colors.mutedForeground}
                keyboardType="numeric"
                value={form.securityDeposit}
                onChangeText={(v) => update("securityDeposit", v)}
              />
            </View>
          </View>

          {/* Owner / Landlord */}
          <Text style={[styles.section, { color: colors.foreground }]}>Owner / Landlord</Text>

          <View style={styles.field}>
            {label("Owner Name", true)}
            <TextInput
              style={inputStyle}
              placeholder="Ramesh Sharma"
              placeholderTextColor={colors.mutedForeground}
              autoCapitalize="words"
              value={form.ownerName}
              onChangeText={(v) => update("ownerName", v)}
            />
          </View>

          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              {label("Owner Phone", true)}
              <TextInput
                style={inputStyle}
                placeholder="+91 98765 43210"
                placeholderTextColor={colors.mutedForeground}
                keyboardType="phone-pad"
                value={form.ownerPhone}
                onChangeText={(v) => update("ownerPhone", v)}
              />
            </View>
            <View style={{ flex: 1 }}>
              {label("Owner Email")}
              <TextInput
                style={inputStyle}
                placeholder="owner@email.com"
                placeholderTextColor={colors.mutedForeground}
                keyboardType="email-address"
                autoCapitalize="none"
                value={form.ownerEmail}
                onChangeText={(v) => update("ownerEmail", v)}
              />
            </View>
          </View>

          {/* Notes */}
          <Text style={[styles.section, { color: colors.foreground }]}>Notes</Text>
          <View style={styles.field}>
            <TextInput
              style={[inputStyle, styles.textarea]}
              placeholder="Any additional info about this rental..."
              placeholderTextColor={colors.mutedForeground}
              multiline
              numberOfLines={3}
              textAlignVertical="top"
              value={form.notes}
              onChangeText={(v) => update("notes", v)}
            />
          </View>

          <Pressable
            onPress={submit}
            style={({ pressed }) => [
              styles.submitBtn,
              { backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1 },
            ]}
          >
            <Feather name="check" size={18} color="#fff" />
            <Text style={styles.submitText}>Save Rental Property</Text>
          </Pressable>
        </View>
      </KeyboardAwareScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: 20, paddingBottom: 16 },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  title: { fontSize: 20, fontWeight: "900" },
  sub: { fontSize: 12, marginTop: 2 },
  form: { paddingHorizontal: 20 },
  section: {
    fontSize: 14,
    fontWeight: "800",
    marginTop: 8,
    marginBottom: 12,
    textTransform: "uppercase",
    letterSpacing: 0.5,
    opacity: 0.6,
  },
  field: { marginBottom: 14 },
  row: { flexDirection: "row", gap: 10, marginBottom: 14 },
  label: { fontSize: 13, fontWeight: "700", marginBottom: 6 },
  input: {
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 15,
  },
  textarea: { height: 80, paddingTop: 12, paddingBottom: 12 },
  submitBtn: {
    height: 52,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 10,
    marginBottom: 10,
  },
  submitText: { color: "#fff", fontSize: 15, fontWeight: "800" },
});
