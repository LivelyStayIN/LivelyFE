import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useState } from "react";
import {
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import RazorpayModal from "@/components/RazorpayModal";
import { RentPayment, useApp } from "@/context/AppContext";
import { useColors } from "@/hooks/useColors";

function formatRent(n: number) {
  if (n >= 100000) return `₹${(n / 100000).toFixed(1)}L`;
  if (n >= 1000) return `₹${(n / 1000).toFixed(0)}K`;
  return `₹${n}`;
}

function getMonthOptions() {
  const opts: { value: string; label: string }[] = [];
  const now = new Date();
  for (let i = 0; i <= 11; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    opts.push({
      value: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`,
      label: d.toLocaleDateString("en-IN", { month: "long", year: "numeric" }),
    });
  }
  return opts;
}

function formatPaidOn(iso: string) {
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export default function RentalDetailScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { rentals, addRentPayment, getPaymentsForRental } = useApp();

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;

  const rental = rentals.find((r) => r.id === id);
  const payments = rental ? getPaymentsForRental(rental.id) : [];
  const months = getMonthOptions();

  const [selectedMonth, setSelectedMonth] = useState(months[0].value);
  const [showRazorpay, setShowRazorpay] = useState(false);

  if (!rental) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background, justifyContent: "center", alignItems: "center" }]}>
        <Text style={{ color: colors.mutedForeground }}>Rental not found.</Text>
        <Pressable onPress={() => router.back()} style={{ marginTop: 16 }}>
          <Text style={{ color: colors.primary, fontWeight: "700" }}>Go back</Text>
        </Pressable>
      </View>
    );
  }

  const selectedMonthLabel = months.find((m) => m.value === selectedMonth)?.label ?? selectedMonth;
  const alreadyPaid = payments.some((p) => p.forMonth === selectedMonthLabel);

  const handlePaySuccess = async ({ transactionId, method }: { transactionId: string; method: string }) => {
    const pay: RentPayment = {
      id: `pay_${Date.now()}`,
      rentalId: rental.id,
      amount: rental.monthlyRent,
      forMonth: selectedMonthLabel,
      paidOn: new Date().toISOString(),
      transactionId,
      method,
    };
    await addRentPayment(pay);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  const callOwner = () => Linking.openURL(`tel:${rental.ownerPhone}`);
  const whatsappOwner = () =>
    Linking.openURL(`https://wa.me/${rental.ownerPhone.replace(/\D/g, "")}`);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: bottomPad + 20 }}
      >
        {/* Header */}
        <View style={[styles.header, { paddingTop: topPad + 10, backgroundColor: colors.background }]}>
          <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={12}>
            <Feather name="arrow-left" size={20} color={colors.foreground} />
          </Pressable>
          <Text style={[styles.headerTitle, { color: colors.foreground }]} numberOfLines={1}>
            {rental.societyName}
          </Text>
        </View>

        {/* Main info card */}
        <View style={[styles.infoCard, { backgroundColor: colors.primaryLight, marginHorizontal: 16 }]}>
          <View style={styles.infoCardTop}>
            <View style={[styles.houseIcon, { backgroundColor: colors.primary }]}>
              <Feather name="home" size={22} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.infoTitle, { color: colors.primaryDark }]}>
                {rental.societyName}
              </Text>
              <Text style={[styles.infoFlat, { color: colors.primaryDark }]}>
                Flat {rental.flatNumber} · {rental.city}
              </Text>
            </View>
          </View>
          <Text style={[styles.infoAddress, { color: colors.primaryDark }]}>
            {rental.address}
          </Text>

          <View style={styles.statsRow}>
            <View style={[styles.statBox, { backgroundColor: "rgba(255,255,255,0.7)" }]}>
              <Text style={[styles.statBoxVal, { color: colors.primaryDark }]}>
                {formatRent(rental.monthlyRent)}/mo
              </Text>
              <Text style={[styles.statBoxLabel, { color: colors.primaryDark }]}>Rent</Text>
            </View>
            {rental.securityDeposit ? (
              <View style={[styles.statBox, { backgroundColor: "rgba(255,255,255,0.7)" }]}>
                <Text style={[styles.statBoxVal, { color: colors.primaryDark }]}>
                  {formatRent(rental.securityDeposit)}
                </Text>
                <Text style={[styles.statBoxLabel, { color: colors.primaryDark }]}>Deposit</Text>
              </View>
            ) : null}
            <View style={[styles.statBox, { backgroundColor: "rgba(255,255,255,0.7)" }]}>
              <Text style={[styles.statBoxVal, { color: colors.primaryDark }]}>
                {rental.moveInDate}
              </Text>
              <Text style={[styles.statBoxLabel, { color: colors.primaryDark }]}>Move-in</Text>
            </View>
            {rental.moveOutDate ? (
              <View style={[styles.statBox, { backgroundColor: "rgba(255,255,255,0.7)" }]}>
                <Text style={[styles.statBoxVal, { color: colors.primaryDark }]}>
                  {rental.moveOutDate}
                </Text>
                <Text style={[styles.statBoxLabel, { color: colors.primaryDark }]}>Move-out</Text>
              </View>
            ) : null}
          </View>
        </View>

        {/* Owner info */}
        <View style={[styles.ownerCard, { backgroundColor: colors.card, borderColor: colors.border, marginHorizontal: 16, marginTop: 12 }]}>
          <Text style={[styles.sectionLabel, { color: colors.foreground }]}>Owner / Landlord</Text>
          <View style={styles.ownerRow}>
            <View style={[styles.ownerAvatar, { backgroundColor: colors.primaryLight }]}>
              <Text style={[styles.ownerInitial, { color: colors.primaryDark }]}>
                {rental.ownerName.charAt(0).toUpperCase()}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.ownerName, { color: colors.foreground }]}>{rental.ownerName}</Text>
              <Text style={[styles.ownerPhone, { color: colors.mutedForeground }]}>{rental.ownerPhone}</Text>
              {rental.ownerEmail ? (
                <Text style={[styles.ownerPhone, { color: colors.mutedForeground }]}>{rental.ownerEmail}</Text>
              ) : null}
            </View>
            <View style={styles.ownerActions}>
              <Pressable
                onPress={callOwner}
                style={({ pressed }) => [
                  styles.ownerBtn,
                  { backgroundColor: colors.primary, opacity: pressed ? 0.85 : 1 },
                ]}
              >
                <Feather name="phone" size={15} color="#fff" />
              </Pressable>
              <Pressable
                onPress={whatsappOwner}
                style={({ pressed }) => [
                  styles.ownerBtn,
                  { backgroundColor: "#25D366", opacity: pressed ? 0.85 : 1 },
                ]}
              >
                <Feather name="message-circle" size={15} color="#fff" />
              </Pressable>
            </View>
          </View>
        </View>

        {/* Notes */}
        {rental.notes ? (
          <View style={[styles.notesCard, { backgroundColor: colors.card, borderColor: colors.border, marginHorizontal: 16, marginTop: 12 }]}>
            <Text style={[styles.sectionLabel, { color: colors.foreground }]}>Notes</Text>
            <Text style={[styles.notesText, { color: colors.mutedForeground }]}>{rental.notes}</Text>
          </View>
        ) : null}

        {/* Pay Rent */}
        <View style={[styles.paySection, { marginHorizontal: 16, marginTop: 16 }]}>
          <Text style={[styles.sectionLabel, { color: colors.foreground, marginBottom: 12 }]}>
            Pay Rent
          </Text>

          <Text style={[styles.monthPickLabel, { color: colors.mutedForeground }]}>
            Select month
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8, paddingBottom: 4 }}
          >
            {months.map((m) => {
              const paid = payments.some((p) => p.forMonth === m.label);
              const sel = selectedMonth === m.value;
              return (
                <Pressable
                  key={m.value}
                  onPress={() => setSelectedMonth(m.value)}
                  style={[
                    styles.monthChip,
                    {
                      borderColor: sel ? colors.primary : colors.border,
                      backgroundColor: sel
                        ? colors.primaryLight
                        : paid
                        ? "#E6F9F2"
                        : colors.card,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.monthChipText,
                      {
                        color: sel
                          ? colors.primaryDark
                          : paid
                          ? "#00A86B"
                          : colors.mutedForeground,
                      },
                    ]}
                  >
                    {m.label}
                  </Text>
                  {paid && <Feather name="check-circle" size={12} color="#00A86B" />}
                </Pressable>
              );
            })}
          </ScrollView>

          {alreadyPaid ? (
            <View style={[styles.alreadyPaidBanner, { backgroundColor: "#E6F9F2" }]}>
              <Feather name="check-circle" size={16} color="#00A86B" />
              <Text style={[styles.alreadyPaidText, { color: "#00A86B" }]}>
                Rent already paid for {selectedMonthLabel}
              </Text>
            </View>
          ) : (
            <Pressable
              onPress={() => setShowRazorpay(true)}
              style={({ pressed }) => [
                styles.payBtn,
                { backgroundColor: "#072654", opacity: pressed ? 0.85 : 1 },
              ]}
              accessibilityRole="button"
              testID="open-test-checkout"
            >
              <Text style={styles.payBtnLabel}>Open</Text>
              <Text style={styles.payBtnRazorpay}>Razorpay test checkout</Text>
              <Text style={styles.payBtnAmount}>· ₹{rental.monthlyRent.toLocaleString("en-IN")}</Text>
            </Pressable>
          )}
          {!alreadyPaid ? (
            <Text style={[styles.testPaymentNote, { color: colors.mutedForeground }]}>
              Simulation only · no money charged
            </Text>
          ) : null}
        </View>

        {/* Payment History */}
        <View style={{ marginHorizontal: 16, marginTop: 20 }}>
          <Text style={[styles.sectionLabel, { color: colors.foreground, marginBottom: 12 }]}>
            Payment History{" "}
            <Text style={[styles.payCount, { color: colors.mutedForeground }]}>
              ({payments.length})
            </Text>
          </Text>

          {payments.length === 0 ? (
            <View style={[styles.noPayments, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.noPayText, { color: colors.mutedForeground }]}>
                No payments recorded yet
              </Text>
            </View>
          ) : (
            payments.map((p) => (
              <View
                key={p.id}
                style={[styles.payRow, { backgroundColor: colors.card, borderColor: colors.border }]}
              >
                <View style={[styles.payIconWrap, { backgroundColor: "#E6F9F2" }]}>
                  <Feather name="check" size={14} color="#00A86B" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.payMonth, { color: colors.foreground }]}>{p.forMonth}</Text>
                  <Text style={[styles.payMeta, { color: colors.mutedForeground }]}>
                    {p.method} · {formatPaidOn(p.paidOn)}
                  </Text>
                  {p.transactionId.startsWith("test_pay_") ? (
                    <Text style={styles.testHistoryLabel}>
                      Test simulation · no money moved
                    </Text>
                  ) : null}
                  <Text style={[styles.payTxn, { color: colors.mutedForeground }]}>
                    {p.transactionId}
                  </Text>
                </View>
                <Text style={[styles.payAmt, { color: "#00A86B" }]}>
                  ₹{p.amount.toLocaleString("en-IN")}
                </Text>
              </View>
            ))
          )}
        </View>
      </ScrollView>

      <RazorpayModal
        visible={showRazorpay}
        onClose={() => setShowRazorpay(false)}
        amount={rental.monthlyRent}
        merchantName={rental.societyName}
        paymentFor={`${selectedMonthLabel} rent`}
        onSuccess={handlePaySuccess}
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
    paddingBottom: 12,
    gap: 10,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: { fontSize: 18, fontWeight: "800", flex: 1 },

  infoCard: { borderRadius: 16, padding: 16 },
  infoCardTop: { flexDirection: "row", alignItems: "flex-start", gap: 12, marginBottom: 8 },
  houseIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  infoTitle: { fontSize: 16, fontWeight: "900" },
  infoFlat: { fontSize: 12, marginTop: 2 },
  infoAddress: { fontSize: 12, lineHeight: 18, marginBottom: 14, opacity: 0.8 },
  statsRow: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  statBox: { borderRadius: 10, padding: 10, minWidth: 80 },
  statBoxVal: { fontSize: 13, fontWeight: "800" },
  statBoxLabel: { fontSize: 10, marginTop: 2, opacity: 0.7 },

  ownerCard: { borderRadius: 14, borderWidth: 1, padding: 14 },
  sectionLabel: { fontSize: 14, fontWeight: "800", marginBottom: 10 },
  ownerRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  ownerAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  ownerInitial: { fontSize: 18, fontWeight: "800" },
  ownerName: { fontSize: 14, fontWeight: "700" },
  ownerPhone: { fontSize: 12, marginTop: 2 },
  ownerActions: { flexDirection: "row", gap: 8 },
  ownerBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },

  notesCard: { borderRadius: 14, borderWidth: 1, padding: 14 },
  notesText: { fontSize: 13, lineHeight: 20 },

  paySection: {},
  monthPickLabel: { fontSize: 12, marginBottom: 8 },
  monthChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1.5,
  },
  monthChipText: { fontSize: 12, fontWeight: "700" },
  alreadyPaidBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 10,
    padding: 12,
    marginTop: 12,
  },
  alreadyPaidText: { fontSize: 13, fontWeight: "700" },
  payBtn: {
    marginTop: 12,
    height: 52,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  payBtnLabel: { color: "rgba(255,255,255,0.7)", fontSize: 13 },
  payBtnRazorpay: { color: "#fff", fontSize: 16, fontWeight: "900" },
  payBtnAmount: { color: "rgba(255,255,255,0.85)", fontSize: 14 },
  testPaymentNote: { fontSize: 11, textAlign: "center", marginTop: 7 },

  payCount: { fontWeight: "400" },
  noPayments: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 20,
    alignItems: "center",
  },
  noPayText: { fontSize: 13 },
  payRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    marginBottom: 8,
  },
  payIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  payMonth: { fontSize: 13, fontWeight: "700" },
  payMeta: { fontSize: 11, marginTop: 2 },
  testHistoryLabel: { fontSize: 10, color: "#936000", marginTop: 2 },
  payTxn: { fontSize: 10, marginTop: 1, fontVariant: ["tabular-nums"] },
  payAmt: { fontSize: 14, fontWeight: "800" },
});
