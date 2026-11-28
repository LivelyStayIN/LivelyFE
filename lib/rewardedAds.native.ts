import { AdEventType, RewardedAd, RewardedAdEventType, TestIds } from "react-native-google-mobile-ads";
import { Platform } from "react-native";
import Constants from "expo-constants";

let initialization: Promise<unknown> | null = null;

function getAdUnitId(): string {
  if (__DEV__) return TestIds.REWARDED;
  const adUnitId = Platform.OS === "ios"
    ? process.env.EXPO_PUBLIC_ADMOB_REWARDED_IOS_ID
    : process.env.EXPO_PUBLIC_ADMOB_REWARDED_ANDROID_ID;
  if (!adUnitId) {
    throw new Error("Configure the production AdMob rewarded ad unit ID before release.");
  }
  if (
    !Constants.expoConfig?.extra?.admobProductionAppIdsConfigured ||
    adUnitId.includes("3940256099942544")
  ) {
    throw new Error("Replace the AdMob test App ID and ad unit with production IDs before release.");
  }
  return adUnitId;
}

export async function showRewardedContactAd(
  userId: string,
  sessionId: string
): Promise<boolean> {
  initialization ??= import("react-native-google-mobile-ads").then(({ default: mobileAds }) =>
    mobileAds().initialize()
  );
  await initialization;

  const ad = RewardedAd.createForAdRequest(getAdUnitId(), {
    requestNonPersonalizedAdsOnly: true,
    serverSideVerificationOptions: {
      userId,
      customData: sessionId,
    },
  });

  return new Promise<boolean>((resolve, reject) => {
    let rewardEarned = false;
    let finished = false;
    const unsubscribe = [
      ad.addAdEventListener(RewardedAdEventType.LOADED, () => {
        void ad.show().catch(finishWithError);
      }),
      ad.addAdEventListener(RewardedAdEventType.EARNED_REWARD, () => {
        rewardEarned = true;
      }),
      ad.addAdEventListener(AdEventType.CLOSED, () => finish(rewardEarned)),
      ad.addAdEventListener(AdEventType.ERROR, finishWithError),
    ];

    function cleanup() {
      unsubscribe.forEach((removeListener) => removeListener());
    }

    function finish(earned: boolean) {
      if (finished) return;
      finished = true;
      cleanup();
      resolve(earned);
    }

    function finishWithError(error: Error) {
      if (finished) return;
      finished = true;
      cleanup();
      reject(error);
    }

    ad.load();
  });
}
