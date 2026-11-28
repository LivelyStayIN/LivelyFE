# Project code review and summary

> Portable notes for the Lively app project and setup discussion. This is a summary of the chat, not a verbatim transcript. No secret values are included.

## Project

- **App:** Lively, a property and PG listing application.
- **Workspace when this note was created:** `D:\Ritesh\Lively\FE`
- **Chat/session title:** Project code review and summary
- **Current project folder:** expected to move. After moving, replace the path in the commands below with the new folder.

## Technology stack

Versions below were read from the project lockfile at the time of this chat:

| Area | Technology |
| --- | --- |
| Frontend | Expo SDK 54 (`expo` 54.0.38), React Native 0.81.5, React 19.1.0 |
| Navigation | Expo Router 6.0.24 |
| Language | TypeScript 5.9.3 |
| Backend | Supabase Auth, PostgreSQL, Storage, and Edge Functions |
| Supabase JS client | `@supabase/supabase-js` 2.109.0 |
| Local storage | AsyncStorage 2.2.0 |
| Ads | Google AdMob through `react-native-google-mobile-ads` 15.7.0 |
| Geocoding | Google Maps Geocoding API via a Supabase Edge Function |
| Payments | Razorpay Checkout for web contact-credit purchases only |
| Native build workflow | Expo local builds; project does not use EAS |

Supabase's hosted PostgreSQL and Edge Function runtime versions are managed by Supabase and are not pinned in this app repository.

## Backend and feature state

The app's primary backend is Supabase:

- Supabase Auth provides email/password and Google OAuth identities.
- `public.profiles` is linked to the Auth user ID.
- Property and PG listings, listing image Storage, contact entitlements, permanent contact unlocks, referral credits, and nearby property search use Supabase.
- Sensitive operations such as contact reveals, reward validation, payment confirmation, and nearby filtering are enforced by database functions and Edge Functions.
- The app uses AsyncStorage for the Auth session and local-only/temporary state.

Some features are still local or simulated: favorites, recently viewed, boosts, rental tracking, rent-payment simulation, and tenant data. Native Apple/Google in-app purchase and receipt verification are not implemented.

## Canonical Supabase files

There is now one canonical SQL schema:

- `supabase\schema.sql` - consolidated base schema plus contact access, contact credits, referrals, rewarded-ad records, Razorpay order records, and nearby search.
- `supabase\README.md` - schema and technology overview.
- `supabase\INTEGRATION_GUIDE.md` - environment, OAuth, and rollout context.
- `supabase\PROVIDER_SETUP.md` - detailed Google Sign-In, AdMob, Razorpay, Edge Function secrets, and deployment instructions.
- `supabase\config.toml` - function JWT settings. JWT verification is disabled only for signed AdMob and Razorpay webhook callbacks.
- `supabase\functions\` - geocoding, AdMob SSV, and Razorpay Edge Functions.
- `supabase\LEGACY-Screen-to-Table-Map.docx` - historical screen/table document; some older contents may not reflect the latest schema.

The earlier root-level SQL files were consolidated and removed. The combined schema was checked for the expected sections and to ensure only one `.sql` file remains. **It was not applied to a live Supabase project.** Back up and test against staging before applying it to an existing database or production. The schema's scheduled account-deletion section requires `pg_cron`.

## Environment files and secrets

At the time of the chat, the root `.env.development.local` existed. It is Git-ignored. After moving the project, check that it moved with the project; do not copy its contents into chat or commit it.

Client-safe values belong in the app environment files:

```env
EXPO_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
```

For production, create `.env.production.local` in the project root and use production values there. Keep staging and production Supabase projects separate.

Never put any of these in an `EXPO_PUBLIC_` variable or client bundle:

- Supabase service-role/secret key
- Google OAuth client secret
- Google Maps API key
- Razorpay API secret or webhook secret

Put provider secrets in the Supabase project's Edge Function Secrets. Keep separate values for staging and production.

## Google Sign-In setup summary

The app uses Supabase's browser OAuth flow; it does not use a native Google Sign-In SDK.

1. Create a Google OAuth client of type **Web application**.
2. Add this Google Authorized redirect URI, replacing the project reference:

   ```text
   https://YOUR_PROJECT_REF.supabase.co/auth/v1/callback
   ```

3. Add the Google client ID and secret in Supabase Authentication provider settings.
4. In Supabase Authentication URL Configuration, allow the app destinations:

   ```text
   in.lively.app://auth/callback
   in.lively.app://auth/reset-password
   http://localhost:8081/auth/callback
   http://localhost:8081/auth/reset-password
   ```

   The Google redirect URI is the Supabase `/auth/v1/callback`. The app deep links above are a separate Supabase redirect allowlist.
5. Test sign-in and verify the Auth user and `public.profiles` row have the same ID.

Google does not share a user's Google password with the app. A Google user who wants manual email/password login must set a separate Lively password through the app's password reset flow. Manual login signs into an existing identity; it must not create another record.

## AdMob setup summary

- Development builds use Google's test rewarded ad unit.
- Production requires platform App IDs and rewarded ad-unit IDs. App IDs contain `~`; ad-unit IDs contain `/`.
- Runtime rewarded ad-unit IDs are public identifiers configured as `EXPO_PUBLIC_ADMOB_REWARDED_ANDROID_ID` and `EXPO_PUBLIC_ADMOB_REWARDED_IOS_ID`.
- Native plugin App IDs use `ADMOB_ANDROID_APP_ID` and `ADMOB_IOS_APP_ID`.
- Set the corresponding ad-unit IDs as Supabase secrets named `ADMOB_REWARDED_ANDROID_ID` and `ADMOB_REWARDED_IOS_ID`.
- Configure each rewarded ad unit's server-side verification callback to:

  ```text
  https://YOUR_PROJECT_REF.supabase.co/functions/v1/admob-ssv
  ```

- Configure reward item `contact_unlock`, amount `1`. The backend expects two distinct verified ad completions for one free contact view.
- The SSV handler verifies Google's signed callback. Client callbacks alone do not grant credits.
- Rebuild native Android after native AdMob config changes. Local iOS builds require macOS/Xcode.
- The current production-config guard requires both real platform App IDs.

## Razorpay setup summary

- Razorpay contact-credit checkout is implemented only for web.
- Current backend products: INR 29 for 1 credit and INR 99 for 5 credits.
- Use Razorpay Test Mode first. Configure `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and a separate `RAZORPAY_WEBHOOK_SECRET` as Supabase Edge Function secrets.
- Configure the Razorpay webhook:

  ```text
  https://YOUR_PROJECT_REF.supabase.co/functions/v1/razorpay-contact-webhook
  ```

  Subscribe to `payment.captured` and use the exact same webhook secret in Razorpay and Supabase.
- The order and verification functions require an authenticated user. Payment is credited only after trusted server verification.
- Do not use Razorpay for digital contact credits inside store-distributed native apps. Apple/Google billing and server-side receipt validation remain unimplemented.

## Supabase Edge Functions

Functions in the project:

- `geocode-listing`
- `admob-ssv`
- `create-razorpay-contact-order`
- `verify-razorpay-contact-payment`
- `razorpay-contact-webhook`

Provider secrets required by current functions include:

```text
GOOGLE_MAPS_GEOCODING_API_KEY
ADMOB_REWARDED_ANDROID_ID
ADMOB_REWARDED_IOS_ID
RAZORPAY_KEY_ID
RAZORPAY_KEY_SECRET
RAZORPAY_WEBHOOK_SECRET
```

Supabase supplies its own URL and server keys at function runtime. Do not copy the service-role key into the app.

## Android commands in Windows CMD

Open **Command Prompt**, not PowerShell. Update the path if the project was moved:

```cmd
cd /d D:\Ritesh\Lively\FE
```

Check Android devices/emulators:

```cmd
adb devices -l
```

If needed, list and start an emulator:

```cmd
"%ANDROID_HOME%\emulator\emulator.exe" -list-avds
start "" "%ANDROID_HOME%\emulator\emulator.exe" -avd YOUR_AVD_NAME
```

Wait for the emulator to finish booting and confirm it appears in `adb devices -l`.

Development build using `.env.development.local`:

```cmd
cd /d D:\Ritesh\Lively\FE
set "NODE_ENV=development"
npx expo run:android
```

For subsequent JavaScript-only work after the native app is installed:

```cmd
cd /d D:\Ritesh\Lively\FE
set "NODE_ENV=development"
npx expo start --dev-client
```

Local release-variant build using `.env.production.local`:

```cmd
cd /d D:\Ritesh\Lively\FE
set "NODE_ENV=production"
npx expo run:android --variant release
```

Check Expo's output to confirm it loaded the intended environment file before building. Clear the variable in the current CMD window when done:

```cmd
set "NODE_ENV="
```

The release-variant command does not by itself configure Play Store signing or make a Play Store-ready bundle. Avoid using live payment credentials while testing.

## Important Android-folder note

An earlier `npx expo run:android` attempt reported the native Android project as malformed and Expo cleared/re-generated the `android` folder during prebuild. The command was interrupted while Expo was opening an emulator; the app was not confirmed to have installed or launched. If the project was moved, inspect `android\` and preserve/restore any custom native changes before continuing.

## Validation previously reported

- `npm run typecheck` passed.
- Expo web export passed.
- Expo Android bundle export passed.
- These are not a full Android Gradle build or a device test.
- Supabase SQL, OAuth provider configuration, AdMob SSV, and Razorpay payments were not tested against live provider accounts.

