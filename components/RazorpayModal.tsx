import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type PayMethod = "upi" | "card" | "netbanking";
type Stage = "select" | "processing" | "success" | "failed";

interface Props {
  visible: boolean;
  onClose: () => void;
  amount: number;
  merchantName: string;
  paymentFor: string;
  onSuccess: (info: { transactionId: string; method: string }) => void;
}

const BANKS = ["SBI", "HDFC Bank", "ICICI Bank", "Axis Bank", "Kotak Mahindra", "PNB", "Bank of Baroda", "Yes Bank"];

function formatAmount(n: number) {
  return n.toLocaleString("en-IN");
}

function genTxnId() {
  return "test_pay_" + Math.random().toString(36).slice(2, 14).toUpperCase();
}

export default function RazorpayModal({ visible, onClose, amount, merchantName, paymentFor, onSuccess }: Props) {
  const insets = useSafeAreaInsets();
  const [method, setMethod] = useState<PayMethod>("upi");
  const [stage, setStage] = useState<Stage>("select");
  const [txnId, setTxnId] = useState("");
  const [paidMethod, setPaidMethod] = useState("");
  const [selectedBank, setSelectedBank] = useState("");

  const reset = () => {
    setStage("select");
    setMethod("upi");
    setSelectedBank("");
    setTxnId("");
    setPaidMethod("");
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const simulatePayment = async (succeeds: boolean) => {
    setStage("processing");
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    await new Promise((r) => setTimeout(r, 900));

    if (!succeeds) {
      setStage("failed");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }

    const methodLabel =
      method === "upi" ? "UPI · TEST" :
      method === "card" ? "Card · TEST" :
      `${selectedBank} · TEST`;
    const id = genTxnId();
    setTxnId(id);
    setPaidMethod(methodLabel);
    setStage("success");
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onSuccess({ transactionId: id, method: methodLabel });
  };

  const canSimulate = method !== "netbanking" || selectedBank.length > 0;

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen">
      <View style={styles.root}>
        {/* Test-mode header: this checkout is intentionally local-only. */}
        <View style={[styles.rpHeader, { paddingTop: insets.top + 12 }]}>
          <View style={styles.rpHeaderRow}>
            <View>
              <View style={styles.rpLogo}>
                <Text style={styles.rpLogoText}>razorpay</Text>
              </View>
              <Text style={styles.rpMerchant}>{merchantName}</Text>
            </View>
            <Pressable onPress={handleClose} hitSlop={12}>
              <Feather name="x" size={22} color="rgba(255,255,255,0.7)" />
            </Pressable>
          </View>
          <View style={styles.amountRow}>
            <Text style={styles.amountLabel}>Payment for {paymentFor}</Text>
            <Text style={styles.amountValue}>₹{formatAmount(amount)}</Text>
          </View>
        </View>

        <View style={styles.testBanner} accessibilityRole="text">
          <Feather name="info" size={15} color="#7A4A00" />
          <View style={styles.testBannerCopy}>
            <Text style={styles.testBannerTitle}>TEST SIMULATION · NO MONEY CHARGED</Text>
            <Text style={styles.testBannerText}>
              Local demo only. No real payment details or Razorpay keys are used.
            </Text>
          </View>
        </View>

        {stage === "processing" && (
          <View style={styles.centreState}>
            <ActivityIndicator size="large" color="#528FF0" />
            <Text style={styles.processingText}>Running test simulation…</Text>
            <Text style={styles.processingSubText}>No payment is being sent</Text>
          </View>
        )}

        {stage === "success" && (
          <View style={styles.centreState}>
            <View style={styles.successCircle}>
              <Feather name="check" size={38} color="#fff" />
            </View>
            <Text style={styles.successTitle}>Test payment successful</Text>
            <Text style={styles.successSub}>₹{formatAmount(amount)} simulated for {paymentFor}</Text>
            <View style={styles.txnBox}>
              <Text style={styles.txnLabel}>Test transaction ID</Text>
              <Text style={styles.txnId}>{txnId}</Text>
              <Text style={styles.txnLabel}>Simulated method</Text>
              <Text style={styles.txnMethod}>{paidMethod}</Text>
            </View>
            <Text style={styles.noChargeNote}>No money moved. This record is saved only on this device.</Text>
            <Pressable onPress={handleClose} style={styles.doneBtn} testID="test-payment-done">
              <Text style={styles.doneBtnText}>Done</Text>
            </Pressable>
          </View>
        )}

        {stage === "failed" && (
          <View style={styles.centreState}>
            <View style={styles.failedCircle}>
              <Feather name="x" size={36} color="#fff" />
            </View>
            <Text style={styles.successTitle}>Test payment failed</Text>
            <Text style={styles.successSub}>No payment was made or recorded.</Text>
            <Pressable
              onPress={() => setStage("select")}
              style={styles.doneBtn}
              testID="test-payment-retry"
            >
              <Text style={styles.doneBtnText}>Try another test</Text>
            </Pressable>
            <Pressable onPress={handleClose} style={styles.cancelBtn} testID="test-payment-close">
              <Text style={styles.cancelBtnText}>Close</Text>
            </Pressable>
          </View>
        )}

        {stage === "select" && (
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {/* Method Tabs */}
            <View style={styles.tabs}>
              {(["upi", "card", "netbanking"] as PayMethod[]).map((m) => (
                <Pressable
                  key={m}
                  onPress={() => setMethod(m)}
                  style={[styles.tab, method === m && styles.tabActive]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: method === m }}
                  testID={`test-method-${m}`}
                >
                  <Text style={[styles.tabText, method === m && styles.tabTextActive]}>
                    {m === "upi" ? "UPI" : m === "card" ? "Card" : "Net Banking"}
                  </Text>
                </Pressable>
              ))}
            </View>

            <View style={styles.form}>
              <View style={styles.methodInfo}>
                <Feather
                  name={method === "upi" ? "smartphone" : method === "card" ? "credit-card" : "briefcase"}
                  size={20}
                  color={RP_BLUE}
                />
                <View style={styles.methodInfoCopy}>
                  <Text style={styles.methodInfoTitle}>
                    {method === "upi" ? "UPI test flow" : method === "card" ? "Card test flow" : "Net banking test flow"}
                  </Text>
                  <Text style={styles.methodInfoText}>
                    {method === "upi"
                      ? "No UPI ID is requested or sent."
                      : method === "card"
                      ? "No card number, expiry, or CVV is requested."
                      : "Choose a bank to label this local test."}
                  </Text>
                </View>
              </View>

              {method === "netbanking" && (
                <View style={styles.bankGrid}>
                  {BANKS.map((bank) => (
                    <Pressable
                      key={bank}
                      onPress={() => setSelectedBank(bank)}
                      style={[
                        styles.bankChip,
                        selectedBank === bank && styles.bankChipActive,
                      ]}
                      accessibilityRole="button"
                      accessibilityState={{ selected: selectedBank === bank }}
                    >
                      <Text style={[styles.bankText, selectedBank === bank && styles.bankTextActive]}>
                        {bank}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              )}

              <Pressable
                onPress={() => void simulatePayment(true)}
                disabled={!canSimulate}
                style={({ pressed }) => [
                  styles.payBtn,
                  { opacity: !canSimulate ? 0.45 : pressed ? 0.85 : 1 },
                ]}
                testID="simulate-payment-success"
                accessibilityRole="button"
              >
                <Feather name="check" size={15} color="#fff" />
                <Text style={styles.payBtnText}>Simulate success · ₹{formatAmount(amount)}</Text>
              </Pressable>

              <Pressable
                onPress={() => void simulatePayment(false)}
                disabled={!canSimulate}
                style={({ pressed }) => [
                  styles.failBtn,
                  { opacity: !canSimulate ? 0.45 : pressed ? 0.75 : 1 },
                ]}
                testID="simulate-payment-failure"
                accessibilityRole="button"
              >
                <Text style={styles.failBtnText}>Simulate failed payment</Text>
              </Pressable>

              <View style={styles.secureRow}>
                <Feather name="shield" size={12} color="#777" />
                <Text style={styles.secureText}>Demo only · No credentials or payment data are collected</Text>
              </View>
            </View>
          </ScrollView>
        )}

        <View style={{ height: insets.bottom }} />
      </View>
    </Modal>
  );
}

const RP_BLUE = "#072654";
const RP_BTN = "#528FF0";
const RP_SUCCESS = "#00B386";

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#fff" },
  testBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 9,
    marginHorizontal: 16,
    marginTop: 14,
    padding: 12,
    borderRadius: 10,
    backgroundColor: "#FFF3D8",
  },
  testBannerCopy: { flex: 1, gap: 3 },
  testBannerTitle: { color: "#7A4A00", fontSize: 10, fontWeight: "900", letterSpacing: 0.4 },
  testBannerText: { color: "#7A4A00", fontSize: 11, lineHeight: 16 },
  rpHeader: {
    backgroundColor: RP_BLUE,
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  rpHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 16,
  },
  rpLogo: { marginBottom: 4 },
  rpLogoText: { color: "#fff", fontSize: 18, fontWeight: "900", letterSpacing: -0.5 },
  rpMerchant: { color: "rgba(255,255,255,0.7)", fontSize: 13 },
  amountRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  amountLabel: { color: "rgba(255,255,255,0.8)", fontSize: 13 },
  amountValue: { color: "#fff", fontSize: 22, fontWeight: "900" },
  tabs: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: "#EAEAEA",
  },
  tab: {
    flex: 1,
    paddingVertical: 14,
    alignItems: "center",
    borderBottomWidth: 2,
    borderBottomColor: "transparent",
  },
  tabActive: { borderBottomColor: RP_BTN },
  tabText: { fontSize: 13, fontWeight: "600", color: "#888" },
  tabTextActive: { color: RP_BTN, fontWeight: "700" },
  form: { paddingHorizontal: 20, paddingTop: 20 },
  methodInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    borderColor: "#E7EAF0",
    backgroundColor: "#F8FAFD",
    borderRadius: 12,
    padding: 14,
  },
  methodInfoCopy: { flex: 1, gap: 3 },
  methodInfoTitle: { fontSize: 14, fontWeight: "800", color: "#1A1A1A" },
  methodInfoText: { fontSize: 12, lineHeight: 17, color: "#777" },
  bankGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4 },
  bankChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#DDD",
    backgroundColor: "#FAFAFA",
  },
  bankChipActive: { borderColor: RP_BTN, backgroundColor: "#EEF4FF" },
  bankText: { fontSize: 13, color: "#555" },
  bankTextActive: { color: RP_BTN, fontWeight: "700" },
  payBtn: {
    marginTop: 20,
    height: 52,
    backgroundColor: RP_BTN,
    borderRadius: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  payBtnText: { color: "#fff", fontSize: 16, fontWeight: "800" },
  failBtn: {
    minHeight: 46,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#D9DEE8",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 9,
  },
  failBtnText: { color: "#5C6470", fontSize: 13, fontWeight: "700" },
  secureRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    marginTop: 14,
    marginBottom: 20,
  },
  secureText: { fontSize: 10, color: "#777", textAlign: "center", flexShrink: 1 },
  centreState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 30,
    paddingBottom: 40,
  },
  processingText: { fontSize: 18, fontWeight: "700", color: "#1A1A1A", marginTop: 24 },
  processingSubText: { fontSize: 13, color: "#888", marginTop: 6 },
  successCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: RP_SUCCESS,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
  },
  failedCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: "#D94B4B",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
  },
  successTitle: { fontSize: 22, fontWeight: "900", color: "#1A1A1A", marginBottom: 6 },
  successSub: { fontSize: 14, color: "#666", marginBottom: 28 },
  noChargeNote: { fontSize: 12, color: "#666", textAlign: "center", lineHeight: 18, marginTop: -12, marginBottom: 20 },
  txnBox: {
    width: "100%",
    backgroundColor: "#F5F9FF",
    borderRadius: 12,
    padding: 16,
    gap: 2,
    marginBottom: 18,
  },
  txnLabel: { fontSize: 11, color: "#888", marginTop: 8, textTransform: "uppercase", letterSpacing: 0.5 },
  txnId: { fontSize: 13, fontWeight: "700", color: "#1A1A1A", fontVariant: ["tabular-nums"] },
  txnMethod: { fontSize: 13, fontWeight: "700", color: "#1A1A1A" },
  doneBtn: {
    width: "100%",
    height: 52,
    backgroundColor: RP_SUCCESS,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  doneBtnText: { color: "#fff", fontSize: 15, fontWeight: "800" },
  cancelBtn: {
    width: "100%",
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
  },
  cancelBtnText: { color: "#666", fontSize: 14, fontWeight: "700" },
});
