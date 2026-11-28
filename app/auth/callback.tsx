import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { useColors } from "@/hooks/useColors";
import { claimReferralWithSupabase, exchangeAuthCode } from "@/lib/livelyApi";
import { supabase } from "@/lib/supabase";

export default function AuthCallbackScreen() {
  const colors = useColors();
  const router = useRouter();
  const { code, error_description: errorDescription, referral } =
    useLocalSearchParams<{ code?: string; error_description?: string; referral?: string }>();
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const finishSignIn = async () => {
      try {
        if (errorDescription) throw new Error(errorDescription);
        if (typeof code !== "string") {
          throw new Error("The sign-in callback did not include an authorization code.");
        }

        if (Platform.OS === "web") {
          const { error } = await supabase.auth.getSession();
          if (error) throw error;
        } else {
          await exchangeAuthCode(code);
        }

        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;
        if (!data.session) throw new Error("Supabase did not create a sign-in session.");
        if (typeof referral === "string" && referral.trim()) {
          await claimReferralWithSupabase(referral);
        }
        if (active) router.replace("/(tabs)" as any);
      } catch (error) {
        if (active) {
          setMessage(error instanceof Error ? error.message : "Google sign-in could not be completed.");
        }
      }
    };

    void finishSignIn();
    return () => {
      active = false;
    };
  }, [code, errorDescription, referral, router]);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {message ? (
        <>
          <Text style={[styles.message, { color: colors.foreground }]}>{message}</Text>
          <Pressable onPress={() => router.replace("/auth/login" as any)}>
            <Text style={[styles.link, { color: colors.primary }]}>Return to sign in</Text>
          </Pressable>
        </>
      ) : (
        <>
          <ActivityIndicator color={colors.primary} />
          <Text style={[styles.message, { color: colors.mutedForeground }]}>
            Completing Google sign-in...
          </Text>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: "center", justifyContent: "center", padding: 28 },
  message: { textAlign: "center", fontSize: 14, lineHeight: 21, marginVertical: 12 },
  link: { fontSize: 14, fontWeight: "700" },
});
