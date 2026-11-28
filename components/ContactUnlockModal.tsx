import { Feather } from "@expo/vector-icons";
import React, { useEffect, useState } from "react";
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { useApp } from "@/context/AppContext";
import { ContactListingType } from "@/lib/livelyApi";
import { purchaseContactCredits } from "@/lib/razorpay";
import { showRewardedContactAd } from "@/lib/rewardedAds";
import { useColors } from "@/hooks/useColors";

interface ContactUnlockModalProps {
  visible: boolean;
  listingType: ContactListingType;
  listingId: string;
  contactLabel: string;
  onClose: () => void;
  onUnlocked?: () => void;
}

const wait = (milliseconds: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, milliseconds));

export default function ContactUnlockModal({
  visible,
  listingType,
  listingId,
  contactLabel,
  onClose,
  onUnlocked,
}: ContactUnlockModalProps) {
  const colors = useColors();
  const {
    user,
    contactAccess,
    contactAccessReady,
    contactAccessError,
    getContactAdProgress,
    startContactAdSession,
    completeContactUnlockAfterAds,
    redeemContactCredit,
    refreshContactAccess,
  } = useApp();
  const [statusMessage, setStatusMessage] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [completedAds, setCompletedAds] = useState(0);

  useEffect(() => {
    let active = true;
    if (!visible) {
      setStatusMessage("");
      setCompletedAds(0);
      return () => {
        active = false;
      };
    }

    void getContactAdProgress(listingType, listingId)
      .then((count) => {
        if (active) setCompletedAds(count);
      })
      .catch((error: unknown) => {
        if (active) {
          setStatusMessage(
            error instanceof Error ? error.message : "Could not load ad verification progress."
          );
        }
      });

    return () => {
      active = false;
    };
  }, [visible, listingType, listingId, getContactAdProgress]);

  const closeContactUnlock = () => {
    if (isProcessing) return;
    onClose();
  };

  const useCredit = async () => {
    if (isProcessing) return;
    setIsProcessing(true);
    setStatusMessage("");
    try {
      const unlocked = await redeemContactCredit(listingType, listingId);
      if (unlocked) {
        onUnlocked?.();
        onClose();
      } else {
        setStatusMessage("No purchased contact credits are available.");
      }
    } catch (error) {
      setStatusMessage(
        error instanceof Error ? error.message : "Could not use a contact credit."
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const watchRewardedAd = async () => {
    if (isProcessing) return;
    if (!user) {
      setStatusMessage("Sign in to unlock owner contacts.");
      return;
    }

    setIsProcessing(true);
    setStatusMessage("");
    try {
      const sessionId = await startContactAdSession(listingType, listingId);
      const earned = await showRewardedContactAd(user.id, sessionId);
      if (!earned) {
        setStatusMessage("The ad was closed before a reward was earned. No credit was used.");
        return;
      }

      await wait(1200);
      const count = await getContactAdProgress(listingType, listingId);
      setCompletedAds(count);
      if (count < 2) {
        setStatusMessage(
          "Ad completed. Google is verifying it; watch the second ad or check again shortly."
        );
        return;
      }

      const unlocked = await completeContactUnlockAfterAds(listingType, listingId);
      if (unlocked) {
        onUnlocked?.();
        onClose();
      } else {
        setStatusMessage("Google is still verifying the ad reward. Check again in a moment.");
      }
    } catch (error) {
      setStatusMessage(
        error instanceof Error ? error.message : "The rewarded ad could not be completed."
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const checkUnlock = async () => {
    if (isProcessing) return;
    setIsProcessing(true);
    setStatusMessage("");
    try {
      const unlocked = await completeContactUnlockAfterAds(listingType, listingId);
      if (unlocked) {
        onUnlocked?.();
        onClose();
        return;
      }
      setCompletedAds(await getContactAdProgress(listingType, listingId));
      setStatusMessage("Waiting for both rewarded ads to be verified by Google.");
    } catch (error) {
      setStatusMessage(
        error instanceof Error ? error.message : "Could not verify the contact unlock."
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const purchasePack = async (credits: 1 | 5) => {
    if (isProcessing) return;
    setIsProcessing(true);
    setStatusMessage("");
    try {
      await purchaseContactCredits(credits);
      await refreshContactAccess();
      setStatusMessage(`${credits} purchased contact credit${credits === 1 ? "" : "s"} added.`);
    } catch (error) {
      setStatusMessage(
        error instanceof Error ? error.message : "The payment could not be verified."
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const hasFreeCredits = contactAccess.freeContactsRemaining > 0;
  const hasPurchasedCredits = contactAccess.paidContactCredits > 0;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={closeContactUnlock}
    >
      <View style={styles.overlay}>
        <Pressable
          style={styles.backdrop}
          onPress={closeContactUnlock}
          accessibilityRole="button"
          accessibilityLabel="Close contact unlock"
        />
        <View style={[styles.sheet, { backgroundColor: colors.background }]}>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
            <View style={styles.handle} />
            <View style={[styles.icon, { backgroundColor: colors.primaryLight }]}>
              <Feather name="phone" size={20} color={colors.primary} />
            </View>
            <Text style={[styles.title, { color: colors.foreground }]}>Unlock owner contact</Text>
            <Text style={[styles.subtitle, { color: colors.mutedForeground }]} numberOfLines={2}>
              {contactLabel}
            </Text>

            {!contactAccessReady ? (
              <Text style={[styles.note, { color: colors.mutedForeground }]}>
                Loading your contact balance…
              </Text>
            ) : contactAccessError ? (
              <Text style={[styles.status, { color: colors.destructive }]}>
                {contactAccessError}
              </Text>
            ) : (
              <>
                {hasPurchasedCredits ? (
                  <Pressable
                    onPress={useCredit}
                    disabled={isProcessing}
                    style={[
                      styles.creditButton,
                      { backgroundColor: colors.primary, opacity: isProcessing ? 0.6 : 1 },
                    ]}
                    accessibilityRole="button"
                    testID="redeem-contact-credit"
                  >
                    <Feather name="unlock" size={17} color="#fff" />
                    <Text style={styles.creditButtonText}>
                      Use 1 purchased credit · {contactAccess.paidContactCredits} available
                    </Text>
                  </Pressable>
                ) : null}

                {hasFreeCredits ? (
                  <>
                    <View style={[styles.counter, { backgroundColor: colors.primaryLight }]}>
                      <Feather name="gift" size={15} color={colors.primaryDark} />
                      <Text style={[styles.counterText, { color: colors.primaryDark }]}>
                        {contactAccess.freeContactsRemaining} free/referral credits available
                      </Text>
                    </View>
                    <Text style={[styles.instruction, { color: colors.foreground }]}>
                      Complete two rewarded ads to unlock this contact. Ad length varies.
                    </Text>
                    <View style={styles.adProgressRow}>
                      {[0, 1].map((step) => (
                        <View
                          key={step}
                          style={[
                            styles.adProgress,
                            { backgroundColor: completedAds > step ? colors.primary : colors.border },
                          ]}
                        />
                      ))}
                    </View>
                    <Text style={[styles.note, { color: colors.mutedForeground }]}>
                      {completedAds} of 2 ads verified.
                    </Text>
                    <Pressable
                      onPress={watchRewardedAd}
                      disabled={isProcessing}
                      style={[
                        styles.primaryButton,
                        { backgroundColor: colors.primary, opacity: isProcessing ? 0.6 : 1 },
                      ]}
                      accessibilityRole="button"
                      testID="watch-contact-rewarded-ad"
                    >
                      <Feather name="play-circle" size={17} color="#fff" />
                      <Text style={styles.primaryButtonText}>
                        {isProcessing ? "Please wait…" : "Watch rewarded ad"}
                      </Text>
                    </Pressable>
                    {completedAds > 0 ? (
                      <Pressable
                        onPress={checkUnlock}
                        disabled={isProcessing}
                        style={[styles.secondaryButton, { borderColor: colors.border }]}
                        accessibilityRole="button"
                        testID="check-contact-ad-verification"
                      >
                        <Text style={[styles.secondaryButtonText, { color: colors.foreground }]}>
                          Check ad verification
                        </Text>
                      </Pressable>
                    ) : null}
                  </>
                ) : null}

                {!hasFreeCredits && !hasPurchasedCredits ? (
                  <>
                    <View style={[styles.counter, { backgroundColor: colors.primaryLight }]}>
                      <Feather name="lock" size={15} color={colors.primaryDark} />
                      <Text style={[styles.counterText, { color: colors.primaryDark }]}>
                        No unexpired free contact credits remain
                      </Text>
                    </View>
                    <Text style={[styles.instruction, { color: colors.foreground }]}>
                      Contact packs are ₹29 for 1 credit or ₹99 for 5 credits.
                    </Text>
                    {Platform.OS === "web" ? (
                      <>
                        <Pressable
                          onPress={() => void purchasePack(1)}
                          disabled={isProcessing}
                          style={[
                            styles.purchaseButton,
                            {
                              backgroundColor: colors.card,
                              borderColor: colors.border,
                              opacity: isProcessing ? 0.6 : 1,
                            },
                          ]}
                          accessibilityRole="button"
                          testID="contact-pack-one"
                        >
                          <Text style={[styles.purchaseTitle, { color: colors.foreground }]}>
                            1 contact credit
                          </Text>
                          <Text style={[styles.purchasePrice, { color: colors.primary }]}>₹29</Text>
                        </Pressable>
                        <Pressable
                          onPress={() => void purchasePack(5)}
                          disabled={isProcessing}
                          style={[
                            styles.purchaseButton,
                            {
                              backgroundColor: colors.card,
                              borderColor: colors.border,
                              opacity: isProcessing ? 0.6 : 1,
                            },
                          ]}
                          accessibilityRole="button"
                          testID="contact-pack-five"
                        >
                          <Text style={[styles.purchaseTitle, { color: colors.foreground }]}>
                            5 contact credits
                          </Text>
                          <Text style={[styles.purchasePrice, { color: colors.primary }]}>₹99</Text>
                        </Pressable>
                      </>
                    ) : null}
                    <View
                      style={[
                        styles.unavailable,
                        { backgroundColor: colors.card, borderColor: colors.border },
                      ]}
                    >
                      <Feather name="alert-circle" size={17} color={colors.mutedForeground} />
                      <Text style={[styles.unavailableCopy, { color: colors.mutedForeground }]}>
                        {Platform.OS === "web"
                          ? "Razorpay checkout is available only on web. Your credits are added only after the server verifies payment."
                          : "In-app purchase products and Apple/Google receipt verification are not configured yet. No payment will be taken or credit added from this screen."}
                      </Text>
                    </View>
                  </>
                ) : null}
              </>
            )}

            {statusMessage ? (
              <Text style={[styles.status, { color: colors.primaryDark }]}>{statusMessage}</Text>
            ) : null}

            <Pressable
              onPress={closeContactUnlock}
              disabled={isProcessing}
              style={[styles.closeButton, { borderColor: colors.border }]}
              accessibilityRole="button"
            >
              <Text style={[styles.closeButtonText, { color: colors.foreground }]}>Not now</Text>
            </Pressable>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "flex-end" },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,0.48)" },
  sheet: { maxHeight: "88%", borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  content: { paddingHorizontal: 22, paddingTop: 12, paddingBottom: 28 },
  handle: {
    alignSelf: "center",
    width: 42,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#C7C7C7",
    marginBottom: 20,
  },
  icon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  title: { fontSize: 23, lineHeight: 29, fontWeight: "900" },
  subtitle: { fontSize: 14, marginTop: 5, marginBottom: 20 },
  counter: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    marginBottom: 16,
  },
  counterText: { fontSize: 13, fontWeight: "800" },
  instruction: { fontSize: 15, lineHeight: 21, fontWeight: "700", marginBottom: 14 },
  adProgressRow: { flexDirection: "row", gap: 8, marginBottom: 8 },
  adProgress: { height: 6, flex: 1, borderRadius: 3 },
  note: { fontSize: 12, lineHeight: 17, marginBottom: 14 },
  unavailable: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    borderWidth: 1,
    borderRadius: 14,
    padding: 13,
    marginBottom: 16,
  },
  unavailableCopy: { flex: 1, fontSize: 12, lineHeight: 18 },
  purchaseButton: {
    minHeight: 60,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    marginBottom: 10,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  purchaseTitle: { fontSize: 14, fontWeight: "800" },
  purchasePrice: { fontSize: 16, fontWeight: "900" },
  creditButton: {
    minHeight: 50,
    borderRadius: 14,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
    marginBottom: 16,
    paddingHorizontal: 12,
  },
  creditButtonText: { color: "#fff", fontSize: 14, fontWeight: "800" },
  primaryButton: {
    minHeight: 48,
    borderRadius: 14,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
    marginBottom: 10,
  },
  primaryButtonText: { color: "#fff", fontSize: 14, fontWeight: "800" },
  secondaryButton: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 14,
  },
  secondaryButtonText: { fontSize: 13, fontWeight: "700" },
  status: { fontSize: 12, lineHeight: 17, marginBottom: 12 },
  closeButton: {
    minHeight: 46,
    borderWidth: 1,
    borderRadius: 13,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 2,
  },
  closeButtonText: { fontSize: 14, fontWeight: "700" },
});
