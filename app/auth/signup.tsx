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

import { useColors } from "@/hooks/useColors";
import { signInWithGoogle, signupWithSupabase } from "@/lib/livelyApi";

export default function SignupScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [referralCode, setReferralCode] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;

  const doSignup = async () => {
    if (!name || !email || !password) {
      Alert.alert("Missing fields", "Please fill in all required fields.");
      return;
    }
    if (password.length < 6) {
      Alert.alert("Weak password", "Password must be at least 6 characters.");
      return;
    }
    setLoading(true);
    try {
      const { session } = await signupWithSupabase({
        name: name.trim(),
        email: email.trim(),
        password,
        phone: phone.trim(),
        referralCode,
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      if (session) {
        router.back();
      } else {
        Alert.alert(
          "Check your email",
          "Confirm your email address to finish creating your account.",
          [{ text: "OK", onPress: () => router.back() }]
        );
      }
    } catch (error) {
      Alert.alert(
        "Sign up failed",
        error instanceof Error ? error.message : "Please review your details and try again."
      );
    } finally {
      setLoading(false);
    }
  };

  const doGoogle = () => {
    setLoading(true);
    void signInWithGoogle(referralCode)
      .then((signedIn) => {
        if (signedIn) {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          router.replace("/(tabs)" as any);
        }
      })
      .catch((error: unknown) => {
        Alert.alert(
          "Google sign-in failed",
          error instanceof Error ? error.message : "Please try again."
        );
      })
      .finally(() => setLoading(false));
  };

  const inputStyle = [
    styles.input,
    { backgroundColor: colors.card, borderColor: colors.border, color: colors.foreground },
  ];

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <KeyboardAwareScrollView
        bottomOffset={20}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: bottomPad + 20 }}
      >
        <View style={{ paddingTop: topPad + 10, paddingHorizontal: 20 }}>
          <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={12}>
            <Feather name="arrow-left" size={20} color={colors.foreground} />
          </Pressable>

          <View style={styles.brand}>
            <View style={[styles.logo, { backgroundColor: colors.primary }]}>
              <Feather name="home" size={26} color="#fff" />
            </View>
            <Text style={[styles.appName, { color: colors.foreground }]}>Lively</Text>
            <Text style={[styles.tagline, { color: colors.mutedForeground }]}>Stay IN</Text>
            <Text style={[styles.h1, { color: colors.foreground }]}>Create account</Text>
            <Text style={[styles.sub, { color: colors.mutedForeground }]}>
              Join thousands of property seekers
            </Text>
          </View>

          <View style={styles.fieldGroup}>
            <Text style={[styles.label, { color: colors.foreground }]}>Full name *</Text>
            <TextInput
              style={inputStyle}
              placeholder="Your name"
              placeholderTextColor={colors.mutedForeground}
              autoCapitalize="words"
              value={name}
              onChangeText={setName}
            />
          </View>

          <View style={styles.fieldGroup}>
            <Text style={[styles.label, { color: colors.foreground }]}>Email *</Text>
            <TextInput
              style={inputStyle}
              placeholder="you@email.com"
              placeholderTextColor={colors.mutedForeground}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              value={email}
              onChangeText={setEmail}
            />
          </View>

          <View style={styles.fieldGroup}>
            <Text style={[styles.label, { color: colors.foreground }]}>Phone (optional)</Text>
            <TextInput
              style={inputStyle}
              placeholder="+91 98765 43210"
              placeholderTextColor={colors.mutedForeground}
              keyboardType="phone-pad"
              value={phone}
              onChangeText={setPhone}
            />
          </View>

          <View style={styles.fieldGroup}>
            <Text style={[styles.label, { color: colors.foreground }]}>Referral code (optional)</Text>
            <TextInput
              style={inputStyle}
              placeholder="Enter your friend's code"
              placeholderTextColor={colors.mutedForeground}
              autoCapitalize="characters"
              autoCorrect={false}
              value={referralCode}
              onChangeText={setReferralCode}
            />
          </View>

          <View style={styles.fieldGroup}>
            <Text style={[styles.label, { color: colors.foreground }]}>Password *</Text>
            <View style={styles.pwRow}>
              <TextInput
                style={[inputStyle, { flex: 1, paddingRight: 44 }]}
                placeholder="At least 6 characters"
                placeholderTextColor={colors.mutedForeground}
                secureTextEntry={!showPw}
                value={password}
                onChangeText={setPassword}
              />
              <Pressable
                onPress={() => setShowPw((v) => !v)}
                style={styles.pwToggle}
                hitSlop={8}
              >
                <Feather name={showPw ? "eye-off" : "eye"} size={18} color={colors.mutedForeground} />
              </Pressable>
            </View>
          </View>

          <Pressable
            onPress={doSignup}
            disabled={loading}
            style={({ pressed }) => [
              styles.primaryBtn,
              { backgroundColor: colors.primary, opacity: loading || pressed ? 0.8 : 1 },
            ]}
          >
            <Text style={styles.primaryBtnText}>{loading ? "Creating account..." : "Create Account"}</Text>
          </Pressable>

          <View style={styles.divider}>
            <View style={[styles.divLine, { backgroundColor: colors.border }]} />
            <Text style={[styles.divText, { color: colors.mutedForeground }]}>OR</Text>
            <View style={[styles.divLine, { backgroundColor: colors.border }]} />
          </View>

          <Pressable
            onPress={doGoogle}
            disabled={loading}
            style={({ pressed }) => [
              styles.outlineBtn,
              { borderColor: colors.border, opacity: pressed ? 0.9 : 1 },
            ]}
          >
            <Feather name="globe" size={18} color={colors.foreground} />
            <Text style={[styles.outlineBtnText, { color: colors.foreground }]}>
              Continue with Google
            </Text>
          </Pressable>

          <View style={styles.bottomRow}>
            <Text style={[styles.bottomTxt, { color: colors.mutedForeground }]}>
              Already have an account?{" "}
            </Text>
            <Pressable onPress={() => router.replace("/auth/login" as any)}>
              <Text style={[styles.link, { color: colors.primary }]}>Login</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAwareScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  brand: { alignItems: "center", marginBottom: 24 },
  logo: {
    width: 64,
    height: 64,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  appName: { fontSize: 24, fontWeight: "900", letterSpacing: -0.5 },
  tagline: { fontSize: 13, marginBottom: 14 },
  h1: { fontSize: 26, fontWeight: "900" },
  sub: { fontSize: 13, marginTop: 4, textAlign: "center" },
  fieldGroup: { marginBottom: 14 },
  label: { fontSize: 13, fontWeight: "700", marginBottom: 6 },
  input: {
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 15,
  },
  pwRow: { position: "relative", flexDirection: "row", alignItems: "center" },
  pwToggle: {
    position: "absolute",
    right: 12,
    height: 48,
    justifyContent: "center",
  },
  primaryBtn: {
    height: 52,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
  },
  primaryBtnText: { color: "#fff", fontSize: 15, fontWeight: "800" },
  divider: { flexDirection: "row", alignItems: "center", gap: 12, marginVertical: 20 },
  divLine: { flex: 1, height: 1 },
  divText: { fontSize: 11, fontWeight: "700" },
  outlineBtn: {
    height: 52,
    borderRadius: 12,
    borderWidth: 1.5,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  outlineBtnText: { fontSize: 15, fontWeight: "700" },
  bottomRow: {
    flexDirection: "row",
    justifyContent: "center",
    marginTop: 24,
  },
  bottomTxt: { fontSize: 13 },
  link: { fontSize: 13, fontWeight: "700" },
});
