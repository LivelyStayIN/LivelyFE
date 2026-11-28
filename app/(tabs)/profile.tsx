import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React from "react";
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useApp } from "@/context/AppContext";
import { useColors } from "@/hooks/useColors";

const MENU_ITEMS = [
  { icon: "home" as const, label: "My Listings", key: "listings" },
  { icon: "key" as const, label: "My Rentals", key: "rentals", accent: true },
  { icon: "heart" as const, label: "Saved Properties", key: "saved" },
  { icon: "clock" as const, label: "Recently Viewed", key: "recent" },
  { icon: "bell" as const, label: "Notifications", key: "notifications" },
  { icon: "help-circle" as const, label: "Help & Support", key: "help" },
  { icon: "settings" as const, label: "Settings", key: "settings" },
];

export default function ProfileScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const {
    user,
    isLoggedIn,
    logout,
    favorites,
    recentlyViewed,
    properties,
    rentals,
    getReferralCode,
  } = useApp();

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const tabBarHeight = Platform.OS === "web" ? 84 : 60 + insets.bottom;

  const myListings = properties.filter((p) => p.owner_id === user?.id).length;

  const handleLogout = () => {
    Alert.alert("Sign out", "Are you sure you want to sign out?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sign out",
        style: "destructive",
        onPress: async () => {
          try {
            await logout();
            router.replace("/auth/login" as any);
          } catch (error) {
            Alert.alert(
              "Sign out failed",
              error instanceof Error ? error.message : "Please try again."
            );
          }
        },
      },
    ]);
  };

  const shareReferralCode = async () => {
    try {
      const code = await getReferralCode();
      await Share.share({
        message: `Join me on Lively to find a home. Enter my referral code ${code} when you create your account. I receive 2 contact credits after your email is verified.`,
      });
    } catch (error) {
      Alert.alert(
        "Referral code unavailable",
        error instanceof Error ? error.message : "Could not load your referral code."
      );
    }
  };

  if (!isLoggedIn) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={[styles.header, { paddingTop: topPad + 10 }]}>
          <Text style={[styles.title, { color: colors.foreground }]}>Profile</Text>
        </View>
        <View style={styles.gate}>
          <View style={[styles.avatarLarge, { backgroundColor: colors.primaryLight }]}>
            <Feather name="user" size={36} color={colors.primary} />
          </View>
          <Text style={[styles.gateTitle, { color: colors.foreground }]}>Join Lively</Text>
          <Text style={[styles.gateSub, { color: colors.mutedForeground }]}>
            Sign in to access your profile, saved properties, and listings.
          </Text>
          <Pressable
            onPress={() => router.push("/auth/login" as any)}
            style={({ pressed }) => [
              styles.loginBtn,
              { backgroundColor: colors.primary, opacity: pressed ? 0.9 : 1 },
            ]}
          >
            <Text style={styles.loginBtnText}>Sign in</Text>
          </Pressable>
          <Pressable
            onPress={() => router.push("/auth/signup" as any)}
            style={({ pressed }) => [
              styles.signupBtn,
              { borderColor: colors.border, opacity: pressed ? 0.9 : 1 },
            ]}
          >
            <Text style={[styles.signupBtnText, { color: colors.foreground }]}>Create account</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: tabBarHeight + 20 }}
      >
        <View style={[styles.header, { paddingTop: topPad + 10 }]}>
          <Text style={[styles.title, { color: colors.foreground }]}>Profile</Text>
        </View>

        <View style={[styles.userSection, { borderBottomColor: colors.border }]}>
          <View style={[styles.avatarLarge, { backgroundColor: colors.primaryLight }]}>
            <Text style={[styles.avatarLetter, { color: colors.primaryDark }]}>
              {user!.name.charAt(0).toUpperCase()}
            </Text>
          </View>
          <Text style={[styles.userName, { color: colors.foreground }]}>{user!.name}</Text>
          <Text style={[styles.userEmail, { color: colors.mutedForeground }]}>{user!.email}</Text>
        </View>

        <View style={[styles.statsRow, { borderBottomColor: colors.border }]}>
          {[
            { num: myListings, label: "Listings" },
            { num: favorites.length, label: "Saved" },
            { num: rentals.length, label: "Rentals" },
            { num: recentlyViewed.length, label: "Viewed" },
          ].map((stat) => (
            <View key={stat.label} style={[styles.statCard, { backgroundColor: colors.card }]}>
              <Text style={[styles.statNum, { color: colors.foreground }]}>{stat.num}</Text>
              <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>{stat.label}</Text>
            </View>
          ))}
        </View>

        <Pressable
          onPress={() => void shareReferralCode()}
          style={({ pressed }) => [
            styles.rentalsCard,
            {
              backgroundColor: colors.primaryLight,
              opacity: pressed ? 0.9 : 1,
              marginHorizontal: 16,
              marginTop: 16,
              marginBottom: 8,
            },
          ]}
        >
          <View style={[styles.rentalsIconWrap, { backgroundColor: colors.primary }]}>
            <Feather name="users" size={20} color="#fff" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.rentalsCardTitle, { color: colors.primaryDark }]}>
              Refer a friend
            </Text>
            <Text style={[styles.rentalsCardSub, { color: colors.primaryDark }]}>
              Earn 2 contact credits after their email is verified
            </Text>
          </View>
          <Feather name="share-2" size={18} color={colors.primaryDark} />
        </Pressable>

        {/* Manage your Properties card */}
        <Pressable
          onPress={() => router.push("/(tabs)/list?tab=myListings" as any)}
          style={({ pressed }) => [
            styles.rentalsCard,
            { backgroundColor: colors.primaryLight, opacity: pressed ? 0.9 : 1, marginHorizontal: 16, marginTop: 16, marginBottom: 8 },
          ]}
        >
          <View style={[styles.rentalsIconWrap, { backgroundColor: colors.primary }]}>
            <Feather name="briefcase" size={20} color="#fff" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.rentalsCardTitle, { color: colors.primaryDark }]}>Manage your Properties</Text>
            <Text style={[styles.rentalsCardSub, { color: colors.primaryDark }]}>
              {myListings === 0
                ? "View and edit your active listings"
                : `${myListings} listing${myListings === 1 ? "" : "s"} · Tap to manage`}
            </Text>
          </View>
          <Feather name="chevron-right" size={18} color={colors.primaryDark} />
        </Pressable>

        {/* My Rented Properties card */}
        <Pressable
          onPress={() => router.push("/my-rentals" as any)}
          style={({ pressed }) => [
            styles.rentalsCard,
            { backgroundColor: colors.primaryLight, opacity: pressed ? 0.9 : 1, marginHorizontal: 16, marginBottom: 4 },
          ]}
        >
          <View style={[styles.rentalsIconWrap, { backgroundColor: colors.primary }]}>
            <Feather name="key" size={20} color="#fff" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.rentalsCardTitle, { color: colors.primaryDark }]}>My Rented Properties</Text>
            <Text style={[styles.rentalsCardSub, { color: colors.primaryDark }]}>
              {rentals.length === 0
                ? "Track rent · Pay online · Store details"
                : `${rentals.length} propert${rentals.length === 1 ? "y" : "ies"} · Tap to manage`}
            </Text>
          </View>
          <Feather name="chevron-right" size={18} color={colors.primaryDark} />
        </Pressable>

        {MENU_ITEMS.filter((i) => i.key !== "rentals").map((item) => (
          <Pressable
            key={item.key}
            style={({ pressed }) => [
              styles.menuItem,
              { borderBottomColor: colors.border, backgroundColor: pressed ? colors.card : "transparent" },
            ]}
            onPress={() => {
              if (item.key === "listings") router.push("/(tabs)/list?tab=myListings" as any);
              else if (item.key === "saved") router.push("/(tabs)/saved" as any);
              else if (item.key === "recent") router.push("/recently-viewed" as any);
              else if (item.key === "notifications")
                Alert.alert("Notifications", "Get reminders for rent due dates and new property matches — coming soon.");
              else if (item.key === "help")
                Alert.alert("Help & Support", "Need help?\n\nEmail: support@lively.in\nPhone: 1800-123-4567\n\nWe typically respond within 24 hours.");
              else if (item.key === "settings")
                Alert.alert("Settings", "Manage notification preferences, language, and theme — coming soon.");
            }}
          >
            <View style={[styles.menuIconWrap, { backgroundColor: colors.card }]}>
              <Feather name={item.icon} size={18} color={colors.mutedForeground} />
            </View>
            <Text style={[styles.menuLabel, { color: colors.foreground }]}>{item.label}</Text>
            <Feather name="chevron-right" size={18} color={colors.mutedForeground} />
          </Pressable>
        ))}

        <Pressable
          onPress={handleLogout}
          style={[styles.logoutBtn, { borderColor: colors.destructive }]}
        >
          <Feather name="log-out" size={16} color={colors.destructive} />
          <Text style={[styles.logoutText, { color: colors.destructive }]}>Sign out</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: 20, paddingBottom: 12 },
  title: { fontSize: 22, fontWeight: "900" },
  gate: { alignItems: "center", paddingHorizontal: 30, paddingTop: 40 },
  gateTitle: { fontSize: 24, fontWeight: "900", marginBottom: 10 },
  gateSub: { fontSize: 14, textAlign: "center", lineHeight: 22, marginBottom: 28 },
  loginBtn: {
    width: "100%",
    height: 52,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  loginBtnText: { color: "#fff", fontSize: 15, fontWeight: "800" },
  signupBtn: {
    width: "100%",
    height: 52,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  signupBtnText: { fontSize: 15, fontWeight: "700" },
  userSection: {
    alignItems: "center",
    paddingVertical: 24,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
  },
  avatarLarge: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  avatarLetter: { fontSize: 28, fontWeight: "800" },
  userName: { fontSize: 18, fontWeight: "700", marginBottom: 4 },
  userEmail: { fontSize: 13 },
  statsRow: {
    flexDirection: "row",
    padding: 16,
    gap: 8,
    borderBottomWidth: 1,
  },
  statCard: { flex: 1, borderRadius: 12, padding: 10, alignItems: "center" },
  statNum: { fontSize: 20, fontWeight: "800" },
  statLabel: { fontSize: 10, marginTop: 2 },
  rentalsCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 14,
    padding: 14,
    marginBottom: 8,
  },
  rentalsIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  rentalsCardTitle: { fontSize: 15, fontWeight: "800" },
  rentalsCardSub: { fontSize: 12, marginTop: 2, opacity: 0.8 },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 16,
    gap: 14,
    borderBottomWidth: 1,
  },
  menuIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  menuLabel: { flex: 1, fontSize: 14, fontWeight: "600" },
  logoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginHorizontal: 20,
    marginTop: 20,
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
  },
  logoutText: { fontSize: 14, fontWeight: "700" },
});
