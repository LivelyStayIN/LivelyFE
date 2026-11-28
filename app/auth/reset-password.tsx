import { Feather } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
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
import { exchangeAuthCode, setAccountPassword } from "@/lib/livelyApi";
import { supabase } from "@/lib/supabase";

export default function ResetPasswordScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { code } = useLocalSearchParams<{ code?: string }>();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [checkingLink, setCheckingLink] = useState(true);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;

  useEffect(() => {
    let active = true;
    if (!code) {
      setLinkError("This password link is missing its verification code.");
      setCheckingLink(false);
      return () => {
        active = false;
      };
    }

    const verifyLink = async () => {
      if (Platform.OS === "web") {
        await supabase.auth.getSession();
        return null;
      }

      try {
        await exchangeAuthCode(code);
        return null;
      } catch (error) {
        return error instanceof Error ? error.message : "The password link could not be verified.";
      }
    };

    void verifyLink()
      .then((error) => {
        if (!active) return;
        setLinkError(error ?? null);
        setCheckingLink(false);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setLinkError(
          error instanceof Error ? error.message : "The password link could not be verified."
        );
        setCheckingLink(false);
      });

    return () => {
      active = false;
    };
  }, [code]);

  const savePassword = async () => {
    if (password.length < 6) {
      Alert.alert("Password too short", "Use at least 6 characters.");
      return;
    }
    if (password !== confirmPassword) {
      Alert.alert("Passwords do not match", "Enter the same password in both fields.");
      return;
    }

    setSaving(true);
    try {
      await setAccountPassword(password);
      Alert.alert("Password set", "You can now sign in with your email and this Lively password.", [
        { text: "Continue", onPress: () => router.replace("/(tabs)" as any) },
      ]);
    } catch (error) {
      Alert.alert(
        "Could not set password",
        error instanceof Error ? error.message : "The password could not be updated."
      );
    } finally {
      setSaving(false);
    }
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
        contentContainerStyle={{ paddingTop: topPad + 24, paddingHorizontal: 20, paddingBottom: bottomPad + 20 }}
      >
        <Pressable onPress={() => router.back()} style={styles.backButton} hitSlop={10}>
          <Feather name="arrow-left" size={20} color={colors.foreground} />
        </Pressable>
        <Text style={[styles.title, { color: colors.foreground }]}>Set your Lively password</Text>
        <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
          This is a separate password for Lively. Google does not share your Google password with apps.
        </Text>

        {checkingLink ? (
          <Text style={[styles.status, { color: colors.mutedForeground }]}>Verifying your email link...</Text>
        ) : linkError ? (
          <View>
            <Text style={[styles.error, { color: colors.destructive }]}>{linkError}</Text>
            <Pressable onPress={() => router.replace("/auth/login" as any)} style={styles.linkButton}>
              <Text style={[styles.link, { color: colors.primary }]}>Return to sign in and request a new link</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.form}>
            <Text style={[styles.label, { color: colors.foreground }]}>New password</Text>
            <TextInput
              style={inputStyle}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoCapitalize="none"
              placeholder="At least 6 characters"
              placeholderTextColor={colors.mutedForeground}
            />
            <Text style={[styles.label, { color: colors.foreground }]}>Confirm password</Text>
            <TextInput
              style={inputStyle}
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              secureTextEntry
              autoCapitalize="none"
              placeholder="Enter password again"
              placeholderTextColor={colors.mutedForeground}
            />
            <Pressable
              onPress={savePassword}
              disabled={saving}
              style={({ pressed }) => [
                styles.submit,
                { backgroundColor: colors.primary, opacity: saving || pressed ? 0.75 : 1 },
              ]}
            >
              <Text style={styles.submitText}>{saving ? "Saving..." : "Set password"}</Text>
            </Pressable>
          </View>
        )}
      </KeyboardAwareScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  backButton: { width: 40, height: 40, justifyContent: "center", marginBottom: 18 },
  title: { fontSize: 26, fontWeight: "900" },
  subtitle: { fontSize: 14, lineHeight: 21, marginTop: 8, marginBottom: 24 },
  status: { fontSize: 14, marginTop: 12 },
  error: { fontSize: 14, lineHeight: 20 },
  linkButton: { alignSelf: "flex-start", marginTop: 18 },
  link: { fontSize: 13, fontWeight: "700" },
  form: { gap: 10 },
  label: { fontSize: 13, fontWeight: "700", marginTop: 8 },
  input: { height: 48, borderRadius: 12, borderWidth: 1, paddingHorizontal: 14, fontSize: 15 },
  submit: { height: 52, borderRadius: 12, alignItems: "center", justifyContent: "center", marginTop: 14 },
  submitText: { color: "#fff", fontSize: 15, fontWeight: "800" },
});
