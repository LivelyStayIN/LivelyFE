import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import React from "react";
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

import { RentalProperty, useApp } from "@/context/AppContext";
import { useColors } from "@/hooks/useColors";

function formatRent(n: number) {
  if (n >= 100000) return `₹${(n / 100000).toFixed(1)}L/mo`;
  if (n >= 1000) return `₹${(n / 1000).toFixed(0)}K/mo`;
  return `₹${n}/mo`;
}

function isActive(r: RentalProperty) {
  if (!r.moveOutDate) return true;
  return new Date(r.moveOutDate) >= new Date();
}

export default function MyRentalsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { rentals, deleteRental, getPaymentsForRental } = useApp();

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;

  const confirmDelete = (r: RentalProperty) => {
    Alert.alert("Remove rental?", `This will remove ${r.societyName} and all its payment records.`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: () => {
          deleteRental(r.id);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        },
      },
    ]);
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { paddingTop: topPad + 10 }]}>
        <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={12}>
          <Feather name="arrow-left" size={20} color={colors.foreground} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: colors.foreground }]}>My Rentals</Text>
          <Text style={[styles.sub, { color: colors.mutedForeground }]}>
            Track your rented properties
          </Text>
        </View>
        <Pressable
          onPress={() => router.push("/my-rentals/add" as any)}
          style={({ pressed }) => [
            styles.addBtn,
            { backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1 },
          ]}
        >
          <Feather name="plus" size={18} color="#fff" />
          <Text style={styles.addBtnText}>Add</Text>
        </Pressable>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ padding: 20, paddingBottom: bottomPad + 20 }}
      >
        {rentals.length === 0 && (
          <View style={styles.emptyState}>
            <View style={[styles.emptyIcon, { backgroundColor: colors.primaryLight }]}>
              <Feather name="home" size={32} color={colors.primary} />
            </View>
            <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
              No rentals added yet
            </Text>
            <Text style={[styles.emptySub, { color: colors.mutedForeground }]}>
              Add your rented properties to track rent payments and owner details.
            </Text>
            <Pressable
              onPress={() => router.push("/my-rentals/add" as any)}
              style={({ pressed }) => [
                styles.emptyBtn,
                { backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1 },
              ]}
            >
              <Text style={styles.emptyBtnText}>Add First Rental</Text>
            </Pressable>
          </View>
        )}

        {rentals.map((r) => {
          const active = isActive(r);
          const payments = getPaymentsForRental(r.id);
          return (
            <Pressable
              key={r.id}
              onPress={() => router.push(`/my-rentals/${r.id}` as any)}
              style={({ pressed }) => [
                styles.card,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                  opacity: pressed ? 0.92 : 1,
                },
              ]}
            >
              <View style={styles.cardTop}>
                <View style={{ flex: 1 }}>
                  <View style={styles.cardTitleRow}>
                    <Text style={[styles.cardTitle, { color: colors.foreground }]} numberOfLines={1}>
                      {r.societyName}
                    </Text>
                    <View
                      style={[
                        styles.statusBadge,
                        { backgroundColor: active ? "#E6F9F2" : colors.secondary },
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusText,
                          { color: active ? "#00A86B" : colors.mutedForeground },
                        ]}
                      >
                        {active ? "Active" : "Past"}
                      </Text>
                    </View>
                  </View>
                  <Text style={[styles.cardFlat, { color: colors.mutedForeground }]}>
                    Flat {r.flatNumber} · {r.city}
                  </Text>
                </View>
                <Pressable
                  onPress={() => confirmDelete(r)}
                  hitSlop={8}
                  style={styles.deleteBtn}
                >
                  <Feather name="trash-2" size={16} color={colors.destructive} />
                </Pressable>
              </View>

              <View style={[styles.divider, { backgroundColor: colors.border }]} />

              <View style={styles.cardStats}>
                <View style={styles.stat}>
                  <Feather name="credit-card" size={14} color={colors.mutedForeground} />
                  <Text style={[styles.statVal, { color: colors.foreground }]}>
                    {formatRent(r.monthlyRent)}
                  </Text>
                </View>
                <View style={styles.stat}>
                  <Feather name="calendar" size={14} color={colors.mutedForeground} />
                  <Text style={[styles.statVal, { color: colors.foreground }]}>
                    Since {r.moveInDate}
                  </Text>
                </View>
                <View style={styles.stat}>
                  <Feather name="check-circle" size={14} color={colors.mutedForeground} />
                  <Text style={[styles.statVal, { color: colors.foreground }]}>
                    {payments.length} paid
                  </Text>
                </View>
              </View>
            </Pressable>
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
    paddingBottom: 14,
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
    gap: 5,
    paddingHorizontal: 14,
    height: 38,
    borderRadius: 10,
  },
  addBtnText: { color: "#fff", fontSize: 13, fontWeight: "700" },
  emptyState: { alignItems: "center", paddingTop: 60 },
  emptyIcon: {
    width: 72,
    height: 72,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 18,
  },
  emptyTitle: { fontSize: 18, fontWeight: "800", marginBottom: 8 },
  emptySub: { fontSize: 13, textAlign: "center", lineHeight: 20, marginBottom: 24, maxWidth: 280 },
  emptyBtn: {
    height: 48,
    paddingHorizontal: 28,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyBtnText: { color: "#fff", fontSize: 14, fontWeight: "800" },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 14,
    overflow: "hidden",
  },
  cardTop: {
    flexDirection: "row",
    alignItems: "flex-start",
    padding: 14,
  },
  cardTitleRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4 },
  cardTitle: { fontSize: 15, fontWeight: "800", flexShrink: 1 },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  statusText: { fontSize: 10, fontWeight: "700" },
  cardFlat: { fontSize: 12 },
  deleteBtn: {
    padding: 4,
    marginLeft: 8,
  },
  divider: { height: 1, marginHorizontal: 14 },
  cardStats: {
    flexDirection: "row",
    padding: 12,
    gap: 16,
  },
  stat: { flexDirection: "row", alignItems: "center", gap: 5 },
  statVal: { fontSize: 12, fontWeight: "600" },
});
