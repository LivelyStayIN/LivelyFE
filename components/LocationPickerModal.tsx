import { Feather } from "@expo/vector-icons";
import * as Location from "expo-location";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  getNearbyLocationLabel,
  LOCATION_PRESETS,
  LocationPreset,
  UserLocation,
} from "@/data/locations";
import { useColors } from "@/hooks/useColors";

interface LocationPickerModalProps {
  visible: boolean;
  required: boolean;
  onSelect: (location: UserLocation) => Promise<void>;
  onDismiss: () => void;
}

export default function LocationPickerModal({
  visible,
  required,
  onSelect,
  onDismiss,
}: LocationPickerModalProps) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [showAreas, setShowAreas] = useState(false);
  const [loading, setLoading] = useState(false);
  const [settingsRequired, setSettingsRequired] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const chooseLocation = async (location: UserLocation) => {
    setLoading(true);
    setErrorMessage("");
    try {
      await onSelect(location);
    } catch {
      setErrorMessage("We couldn’t save this location. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const choosePreset = (preset: LocationPreset) => {
    void chooseLocation({
      latitude: preset.latitude,
      longitude: preset.longitude,
      label: `${preset.locality}, ${preset.city}`,
      source: "manual",
    });
  };

  const chooseCurrentLocation = async () => {
    setLoading(true);
    setErrorMessage("");
    setSettingsRequired(false);

    try {
      let latitude: number;
      let longitude: number;
      let label = "Current location";

      if (Platform.OS === "web") {
        if (!globalThis.navigator?.geolocation) {
          throw new Error("Location is not available in this browser.");
        }
        const position = await new Promise<GeolocationPosition>((resolve, reject) => {
          globalThis.navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: true,
            timeout: 15000,
            maximumAge: 30000,
          });
        });
        latitude = position.coords.latitude;
        longitude = position.coords.longitude;
        label =
          getNearbyLocationLabel({ latitude, longitude }) ?? "Current location";
      } else {
        let permission = await Location.getForegroundPermissionsAsync();
        if (!permission.granted) {
          permission = await Location.requestForegroundPermissionsAsync();
        }
        if (!permission.granted) {
          setSettingsRequired(!permission.canAskAgain);
          setErrorMessage(
            permission.canAskAgain
              ? "Location access is off. Allow it to find homes near you, or choose an area instead."
              : "Location access is blocked. Enable it in Settings, or choose an area instead."
          );
          return;
        }

        const position = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        latitude = position.coords.latitude;
        longitude = position.coords.longitude;

        try {
          const addresses = await Location.reverseGeocodeAsync({ latitude, longitude });
          const address = addresses[0];
          const area = address?.district ?? address?.subregion ?? address?.name;
          const city = address?.city ?? address?.region;
          label =
            [area, city].filter(Boolean).join(", ") ||
            getNearbyLocationLabel({ latitude, longitude }) ||
            label;
        } catch {
          label =
            getNearbyLocationLabel({ latitude, longitude }) ?? "Current location";
        }
      }

      await chooseLocation({ latitude, longitude, label, source: "device" });
    } catch {
      setErrorMessage("We couldn’t get your location. Check your settings and try again.");
    } finally {
      setLoading(false);
    }
  };

  const topInset = Platform.OS === "web" ? 67 : insets.top;
  const bottomInset = Platform.OS === "web" ? 34 : insets.bottom;

  const pickerContent = (
    <View style={[styles.backdrop, { paddingTop: topInset, paddingBottom: bottomInset }]}>
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.background,
              borderColor: colors.border,
              paddingBottom: Math.max(bottomInset, 18),
            },
          ]}
        >
          <View style={styles.titleRow}>
            <View style={[styles.pinCircle, { backgroundColor: colors.primaryLight }]}>
              <Feather name="map-pin" size={19} color={colors.primary} />
            </View>
            {!required && (
              <Pressable
                onPress={onDismiss}
                accessibilityRole="button"
                accessibilityLabel="Close location picker"
                style={styles.closeButton}
              >
                <Feather name="x" size={20} color={colors.mutedForeground} />
              </Pressable>
            )}
          </View>

          <Text style={[styles.title, { color: colors.foreground }]}>
            {showAreas ? "Choose an area" : "Find homes close to you"}
          </Text>
          <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
            {showAreas
              ? "Pick a nearby area to see homes within 20 km."
              : "Set your location to see available homes within 20 km."}
          </Text>

          {!showAreas ? (
            <>
              <Pressable
                onPress={chooseCurrentLocation}
                disabled={loading}
                testID="use-current-location"
                accessibilityRole="button"
                accessibilityLabel="Use my current location"
                style={({ pressed }) => [
                  styles.primaryButton,
                  {
                    backgroundColor: colors.primary,
                    opacity: loading ? 0.75 : pressed ? 0.88 : 1,
                  },
                ]}
              >
                {loading ? (
                  <ActivityIndicator color={colors.primaryForeground} />
                ) : (
                  <Feather name="crosshair" size={18} color={colors.primaryForeground} />
                )}
                <Text style={[styles.primaryButtonText, { color: colors.primaryForeground }]}>
                  {loading ? "Finding your location…" : "Use current location"}
                </Text>
              </Pressable>

              {settingsRequired && Platform.OS !== "web" && (
                <Pressable
                  onPress={() => void Linking.openSettings()}
                  style={[styles.settingsButton, { borderColor: colors.border }]}
                >
                  <Feather name="settings" size={16} color={colors.foreground} />
                  <Text style={[styles.settingsText, { color: colors.foreground }]}>
                    Open device settings
                  </Text>
                </Pressable>
              )}

              <Pressable
                onPress={() => {
                  setErrorMessage("");
                  setShowAreas(true);
                }}
                disabled={loading}
                testID="choose-location-manually"
                style={styles.manualButton}
              >
                <Text style={[styles.manualButtonText, { color: colors.primaryDark }]}>
                  Choose an area instead
                </Text>
                <Feather name="arrow-right" size={16} color={colors.primaryDark} />
              </Pressable>

              <View style={[styles.privacyRow, { borderTopColor: colors.border }]}>
                <Feather name="lock" size={13} color={colors.mutedForeground} />
                <Text style={[styles.privacyText, { color: colors.mutedForeground }]}>
                  Your device location is only used to find nearby homes.
                </Text>
              </View>
            </>
          ) : (
            <ScrollView
              style={styles.areaList}
              contentContainerStyle={styles.areaListContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {LOCATION_PRESETS.map((preset) => (
                <Pressable
                  key={`${preset.city}-${preset.locality}`}
                  onPress={() => choosePreset(preset)}
                  disabled={loading}
                  testID={`choose-area-${preset.city}-${preset.locality}`}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.areaRow,
                    {
                      borderBottomColor: colors.border,
                      backgroundColor: pressed ? colors.primaryLight : colors.background,
                    },
                  ]}
                >
                  <View style={[styles.areaIcon, { backgroundColor: colors.primaryLight }]}>
                    <Feather name="map-pin" size={15} color={colors.primary} />
                  </View>
                  <View style={styles.areaText}>
                    <Text style={[styles.areaName, { color: colors.foreground }]}>
                      {preset.locality}
                    </Text>
                    <Text style={[styles.areaCity, { color: colors.mutedForeground }]}>
                      {preset.city}
                    </Text>
                  </View>
                  <Feather name="chevron-right" size={17} color={colors.mutedForeground} />
                </Pressable>
              ))}
              <Pressable
                onPress={() => setShowAreas(false)}
                style={[styles.backButton, { borderColor: colors.border }]}
              >
                <Feather name="arrow-left" size={15} color={colors.foreground} />
                <Text style={[styles.backButtonText, { color: colors.foreground }]}>
                  Back to current location
                </Text>
              </Pressable>
            </ScrollView>
          )}

          {!!errorMessage && (
            <Text accessibilityRole="alert" style={[styles.error, { color: colors.destructive }]}>
              {errorMessage}
            </Text>
          )}
        </View>
    </View>
  );

  if (Platform.OS === "web") {
    return visible ? <View style={styles.webOverlay}>{pickerContent}</View> : null;
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={() => {
        if (!required) onDismiss();
      }}
    >
      {pickerContent}
    </Modal>
  );
}

const styles = StyleSheet.create({
  webOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 1000,
  },
  backdrop: {
    flex: 1,
    justifyContent: "flex-end",
    paddingHorizontal: 12,
    backgroundColor: "rgba(0,0,0,0.48)",
  },
  sheet: {
    width: "100%",
    maxHeight: "88%",
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    borderWidth: 1,
    paddingTop: 24,
    paddingHorizontal: 24,
    overflow: "hidden",
  },
  titleRow: {
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  pinCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
  },
  closeButton: {
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontSize: 25,
    lineHeight: 31,
    fontWeight: "900",
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 21,
    marginTop: 6,
    marginBottom: 22,
  },
  primaryButton: {
    minHeight: 54,
    borderRadius: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  primaryButtonText: {
    fontSize: 15,
    fontWeight: "800",
  },
  settingsButton: {
    marginTop: 10,
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 13,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  settingsText: {
    fontSize: 13,
    fontWeight: "700",
  },
  manualButton: {
    minHeight: 50,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  manualButtonText: {
    fontSize: 14,
    fontWeight: "800",
  },
  privacyRow: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 16,
    marginTop: 4,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  privacyText: {
    flexShrink: 1,
    fontSize: 11,
    lineHeight: 16,
    textAlign: "center",
  },
  areaList: {
    maxHeight: 440,
  },
  areaListContent: {
    paddingBottom: 8,
  },
  areaRow: {
    minHeight: 62,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  areaIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  areaText: {
    flex: 1,
  },
  areaName: {
    fontSize: 14,
    fontWeight: "800",
  },
  areaCity: {
    fontSize: 12,
    marginTop: 2,
  },
  backButton: {
    alignSelf: "flex-start",
    minHeight: 40,
    marginTop: 12,
    paddingHorizontal: 13,
    borderWidth: 1,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  backButtonText: {
    fontSize: 12,
    fontWeight: "700",
  },
  error: {
    marginTop: 12,
    marginBottom: 2,
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
  },
});
