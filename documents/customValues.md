# Lively Custom Values and Prebuild Configuration

This file records the project values that must be kept aligned across source configuration, environment variables, Expo prebuild output, and provider dashboards.

## Core app values

| Setting | Current value | Source |
|---|---|---|
| App name | `Lively` | `app.json` |
| Expo slug | `mobile` | `app.json` |
| App/package ID | `com.lively` | `app.json` and `android/app/build.gradle` |
| Android namespace | `com.lively` | `android/app/build.gradle` |
| App version | `1.0.0` | `app.json` |
| Android version code | `1` | `android/app/build.gradle` |
| Android version name | `1.0.0` | `android/app/build.gradle` |
| Deep-link scheme | `in.lively.app` | `app.json` |
| Expo Router origin | `https://replit.com/` | `app.json` |
| New Architecture | Enabled | `app.json` and `android/gradle.properties` |
| Hermes | Enabled | `android/gradle.properties` |
| Edge-to-edge UI | Enabled | `android/gradle.properties` |

The app ID must remain stable for an existing Play Store listing. The deep-link scheme must remain stable for OAuth redirects.

## Supabase client configuration

Development values currently stored in `.env.development.local`:

```dotenv
EXPO_PUBLIC_SUPABASE_URL=https://djazkxajhggfhmmeqyjj.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_c9RsjZJL16DhNt4qsHT_NA_HVDJ-eVH
```

Alternative supported variable:

```dotenv
EXPO_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
```

The publishable or anon key may be included in the client bundle. Never add any of these to `EXPO_PUBLIC_*` variables:

- Supabase `service_role` or secret key
- Supabase database password
- Google OAuth client secret
- Google Maps API key
- Razorpay API secret
- Razorpay webhook secret

Create production values in `.env.production.local` before a release build:

```dotenv
EXPO_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
```

## Supabase project and redirects

Current project reference:

```text
djazkxajhggfhmmeqyjj
```

Current Supabase auth callback:

```text
https://djazkxajhggfhmmeqyjj.supabase.co/auth/v1/callback
```

Allow these app destinations in Supabase **Authentication > URL Configuration**:

```text
in.lively.app://auth/callback
in.lively.app://auth/reset-password
http://localhost:8081/auth/callback
http://localhost:8081/auth/reset-password
```

Configure Google OAuth in Supabase with the Google web-client ID and secret. The Google Authorized Redirect URI is the Supabase callback above, not the app deep-link URL.

## AdMob development configuration

Current development values in `.env.development.local`:

```dotenv
ADMOB_ANDROID_APP_ID=ca-app-pub-3940256099942544~3347511713
ADMOB_IOS_APP_ID=ca-app-pub-3940256099942544~1458002511
EXPO_PUBLIC_ADMOB_REWARDED_ANDROID_ID=ca-app-pub-3940256099942544/5224354917
EXPO_PUBLIC_ADMOB_REWARDED_IOS_ID=ca-app-pub-3940256099942544/1712485313
```

These are Google's test IDs and are suitable only for development.

After prebuild, the AdMob plugin generates this Android manifest metadata automatically:

```xml
<meta-data
  android:name="com.google.android.gms.ads.APPLICATION_ID"
  android:value="ca-app-pub-3940256099942544~3347511713"
  tools:replace="android:value"/>
```

Do not manually edit or maintain this line. It is generated from `app.config.js`.
const testAppIds = {
  android: "ca-app-pub-3940256099942544~3347511713",
  ios: "ca-app-pub-3940256099942544~1458002511",
};

## AdMob production configuration

Set real values before running Expo prebuild:

```dotenv
ADMOB_ANDROID_APP_ID=ca-app-pub-YOUR_PUBLISHER_ID~YOUR_ANDROID_APP_ID
ADMOB_IOS_APP_ID=ca-app-pub-YOUR_PUBLISHER_ID~YOUR_IOS_APP_ID
EXPO_PUBLIC_ADMOB_REWARDED_ANDROID_ID=ca-app-pub-YOUR_PUBLISHER_ID/YOUR_ANDROID_REWARDED_UNIT
EXPO_PUBLIC_ADMOB_REWARDED_IOS_ID=ca-app-pub-YOUR_PUBLISHER_ID/YOUR_IOS_REWARDED_UNIT
```

Configuration rules:

- `ADMOB_*_APP_ID` values configure the native AdMob SDK plugin.
- App IDs contain `~`.
- `EXPO_PUBLIC_ADMOB_REWARDED_*_ID` values select runtime rewarded-ad units.
- Ad-unit IDs contain `/`.
- The production guard requires real Android and iOS App IDs.
- `__DEV__` continues to use Google's test rewarded unit; production blocks test IDs.

Set the matching rewarded-ad unit values as Supabase Edge Function secrets:

```text
ADMOB_REWARDED_ANDROID_ID=ca-app-pub-YOUR_PUBLISHER_ID/YOUR_ANDROID_REWARDED_UNIT
ADMOB_REWARDED_IOS_ID=ca-app-pub-YOUR_PUBLISHER_ID/YOUR_IOS_REWARDED_UNIT
```

Configure the server-side verification callback on each rewarded ad unit:

```text
https://YOUR_PROJECT_REF.supabase.co/functions/v1/admob-ssv
```

For the current backend, configure the reward item as:

```text
Reward item: contact_unlock
Reward amount: 1
```

The backend requires two distinct verified ad completions for one free contact view.

## Supabase Edge Function secrets

Configure these in the **Supabase project that matches `EXPO_PUBLIC_SUPABASE_URL`**:

```text
GOOGLE_MAPS_GEOCODING_API_KEY=...
ADMOB_REWARDED_ANDROID_ID=...
ADMOB_REWARDED_IOS_ID=...
RAZORPAY_KEY_ID=...
RAZORPAY_KEY_SECRET=...
RAZORPAY_WEBHOOK_SECRET=...
```

Supabase supplies these runtime values to functions automatically:

```text
SUPABASE_URL
SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY
```

Do not copy the service-role key into this project or an app environment file.

## Razorpay configuration

Razorpay checkout is implemented only for the web app. The native Android implementation is a local test-simulation modal and does not create real Razorpay orders.

Current web checkout products:

| Product ID | Credits | Amount |
|---|---:|---:|
| `contact_credit_1` | 1 | INR 29 |
| `contact_credit_5` | 5 | INR 99 |

Supabase Edge Function secrets for test or live Razorpay credentials:

```text
RAZORPAY_KEY_ID=rzp_test_...
RAZORPAY_KEY_SECRET=...
RAZORPAY_WEBHOOK_SECRET=...
```

Use separate test/live credentials. `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET` must be kept separate.

Configure the Razorpay webhook:

```text
https://YOUR_PROJECT_REF.supabase.co/functions/v1/razorpay-contact-webhook
```

Subscribe to the `payment.captured` event. Paste the exact same webhook secret in Razorpay and the Supabase `RAZORPAY_WEBHOOK_SECRET` secret.

Razorpay is not integrated as an in-app native payment flow. Do not present real digital-credit purchases as a Play Store/native payment until Google Play billing and server-side receipt validation are implemented.

## Google Maps/geocoding

The `geocode-listing` Supabase function requires:

```text
GOOGLE_MAPS_GEOCODING_API_KEY=...
```

This key belongs in Supabase Edge Function Secrets. Restrict it to the Google Geocoding API and do not place it in an `EXPO_PUBLIC_*` variable.

## Expo environment files

Current:

```text
.env.development.local
```

Recommended:

```text
.env.local
.env.development.local
.env.production.local
.env.example
```

Do not remove or commit real provider secrets.

## Full clean and regenerate procedure

```powershell
Remove-Item -Recurse -Force .\node_modules -ErrorAction SilentlyContinue
Remove-Item -Recurse -Force .\android\.cxx -ErrorAction SilentlyContinue
Remove-Item -Recurse -Force .\android\build -ErrorAction SilentlyContinue
Remove-Item -Recurse -Force .\android\app\build -ErrorAction SilentlyContinue

npm ci
npx expo prebuild --clean --platform android
npx expo run:android
```

Before prebuild, verify the environment file or shell variables for:

1. `EXPO_PUBLIC_SUPABASE_URL`
2. `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
3. `ADMOB_ANDROID_APP_ID`
4. `ADMOB_IOS_APP_ID`
5. `EXPO_PUBLIC_ADMOB_REWARDED_ANDROID_ID`
6. `EXPO_PUBLIC_ADMOB_REWARDED_IOS_ID`

## Post-prebuild update policy

Normally, no generated Android file needs manual updates.

Do not manually edit these generated files:

- `android/app/src/main/AndroidManifest.xml`
- `android/app/build.gradle`
- `android/settings.gradle`
- `android/gradle.properties`
- `android/build/generated/autolinking/autolinking.json`
- Any generated Gradle package-list files

The source of truth is:

- `app.json`
- `app.config.js`
- `.env.development.local`
- `.env.production.local`
- Installed npm packages
- Supabase Edge Function Secrets

If `npx expo prebuild --clean --platform android` overwrites a native change, place that change in `app.json`, `app.config.js`, or a maintained Expo config plugin instead of editing generated Android files directly.
