const testAppIds = {
  android: "ca-app-pub-3940256099942544~3347511713",
  ios: "ca-app-pub-3940256099942544~1458002511",
};

module.exports = ({ config }) => {
  const androidAppId = process.env.ADMOB_ANDROID_APP_ID;
  const iosAppId = process.env.ADMOB_IOS_APP_ID;

  return {
    ...config,
    extra: {
      ...config.extra,
      admobProductionAppIdsConfigured:
        Boolean(androidAppId && iosAppId) &&
        androidAppId !== testAppIds.android &&
        iosAppId !== testAppIds.ios,
    },
    plugins: [
      ...(config.plugins ?? []),
      [
        "react-native-google-mobile-ads",
        {
          androidAppId: androidAppId || testAppIds.android,
          iosAppId: iosAppId || testAppIds.ios,
        },
      ],
    ],
  };
};
