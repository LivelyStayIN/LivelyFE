# Google Sign-In, AdMob, and Razorpay setup

Follow this in **staging first**. The project already contains the client flows and Supabase Edge Functions, but they will not work until provider credentials, database schema, redirects, and provider callbacks are configured.

## Before you start

1. Create/select a staging Supabase project and keep its project reference handy.
2. Apply [`schema.sql`](./schema.sql) to that project after backing up any existing data. Enable `pg_cron` first if you want its scheduled account-deletion jobs.
3. In the project root, use the existing `.env.development.local`. It is Git-ignored. Do not copy its contents into chat or commit it.
4. In Supabase **Project Settings → API** (or **Data API** on the current dashboard), copy the project URL and the publishable key. Put these client-safe values in `.env.development.local`:

   ```env
   EXPO_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
   EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
   ```

   A legacy anon key is accepted by the code, but prefer the publishable key. Never put a Supabase `service_role`/secret key, Google client secret, Google Maps key, or Razorpay secret in an `EXPO_PUBLIC_` variable. Expo embeds `EXPO_PUBLIC_` values into the app.

5. Deploy the Edge Functions and set their secrets as described below. Keep staging credentials separate from production credentials.

## 1. Google Sign-In

The app uses Supabase Auth's Google provider through a browser OAuth session. It does **not** use a native Google Sign-In SDK. Google passwords are never available to Lively. A Google user who wants email/password login must set a separate Lively password using the app's password-reset flow; this updates the same Supabase Auth identity.

### A. Create the Google OAuth web client

1. In Google Cloud Console, select a project (or create one) and configure the OAuth consent screen / Google Auth Platform branding and audience.
2. For an **External** testing audience, add the Google accounts that will test the app. Before public launch, complete Google's verification/publishing requirements for the requested scopes and audience.
3. Create an OAuth client ID with application type **Web application**.
4. Under **Authorized redirect URIs**, add the Supabase callback for this environment:

   ```text
   https://YOUR_PROJECT_REF.supabase.co/auth/v1/callback
   ```

   This is Google's callback to Supabase. It is not the app callback. Do not enter `in.lively.app://...` here.
5. Copy the web client ID and client secret.

The current app performs OAuth in the browser and does not consume an Android OAuth client ID or SHA-1 fingerprint. The web client ID/secret are configured in Supabase. If a separate native Google SDK is introduced in the future, its Android/iOS OAuth clients and signing fingerprints will need separate setup.

### B. Enable Google in Supabase

1. Open the staging Supabase dashboard → **Authentication → Sign In / Providers → Google** (the exact menu label can vary).
2. Enable Google and paste the Google web **Client ID** and **Client secret**. Save.
3. Open **Authentication → URL Configuration**. Set the **Site URL** to your actual web app URL when one exists. Add these **Redirect URLs**:

   ```text
   in.lively.app://auth/callback
   in.lively.app://auth/reset-password
   http://localhost:8081/auth/callback
   http://localhost:8081/auth/reset-password
   ```

   For a different local web port or a deployed web app, add the exact callback URLs used by that origin too. Do not add a broad wildcard in production. The Google Cloud redirect URI remains the Supabase `/auth/v1/callback` URL above.
4. The native app scheme is `in.lively.app` in `app.json`; rebuilding is required if that scheme ever changes.

### C. Test Google sign-in and password setup

1. Start the app using the staging `.env.development.local` values and sign in with Google using an account allowed by the consent-screen audience.
2. Confirm **Supabase → Authentication → Users** contains that user and `public.profiles` has a row with the same user ID.
3. Test sign-out and Google sign-in again. It should return to the same Supabase user/profile.
4. To also sign in through the email/password form, use the app's **Forgot or need a password?** flow for the Google account's email, follow the reset link, and set a new Lively password. Then sign in using that email and the new Lively password.
5. Never try to use the user's Google password in Lively's password field. The manual login calls `signInWithPassword`; it does not create an account.

For browser-based testing, run the web app at the same origin/port you allowlisted, for example:

```powershell
npx expo start --web --localhost --port 8081
```

For Android, use a local development build rather than Expo Go if testing native modules:

```powershell
npx expo run:android
```

## 2. Google AdMob rewarded ads

This project uses `react-native-google-mobile-ads` 15.7.0. In development (`__DEV__`), the client uses Google's rewarded **test** ad unit. A production build requires real platform-specific App IDs and rewarded ad-unit IDs. The server requires AdMob **server-side verification (SSV)**; a client callback alone cannot grant credits.

### A. Create AdMob apps and rewarded units

1. In AdMob, add the Android app using package name `com.lively` (from `app.json`). Add an iOS app when you have its production bundle ID.
2. For each platform, create a **Rewarded** ad unit.
3. Copy the values and keep the two ID types straight:
   - App ID format uses `~`, for example `ca-app-pub-...~...`.
   - Rewarded ad-unit ID format uses `/`, for example `ca-app-pub-.../...`.
4. Do not use Google's test IDs in a production build. Configure AdMob app readiness, payment profile, app-ads.txt if applicable, and privacy/consent requirements for your markets before release.

### B. Add client IDs to the app environment

Add these to the project-root `.env.development.local` for staging/testing. Use actual AdMob production app and ad-unit IDs in `.env.production.local` only for a production build:

```env
ADMOB_ANDROID_APP_ID=ca-app-pub-YOUR_PUBLISHER_ID~YOUR_ANDROID_APP_ID
ADMOB_IOS_APP_ID=ca-app-pub-YOUR_PUBLISHER_ID~YOUR_IOS_APP_ID
EXPO_PUBLIC_ADMOB_REWARDED_ANDROID_ID=ca-app-pub-YOUR_PUBLISHER_ID/YOUR_ANDROID_REWARDED_UNIT
EXPO_PUBLIC_ADMOB_REWARDED_IOS_ID=ca-app-pub-YOUR_PUBLISHER_ID/YOUR_IOS_REWARDED_UNIT
```

The `ADMOB_*_APP_ID` values configure the native SDK plugin; `EXPO_PUBLIC_ADMOB_REWARDED_*_ID` values select the runtime ad units. The current production guard requires **both** real platform App IDs before it considers production AdMob configured. Even for Android-only release builds, provide the real iOS App ID if you keep this guard unchanged.

The SSV function also needs the platform rewarded ad-unit IDs in Supabase secrets (same ad-unit IDs as above, not App IDs):

```text
ADMOB_REWARDED_ANDROID_ID=ca-app-pub-YOUR_PUBLISHER_ID/YOUR_ANDROID_REWARDED_UNIT
ADMOB_REWARDED_IOS_ID=ca-app-pub-YOUR_PUBLISHER_ID/YOUR_IOS_REWARDED_UNIT
```

### C. Set up server-side verification

1. In the AdMob rewarded ad unit's **Server-side verification** settings, set the callback URL to:

   ```text
   https://YOUR_PROJECT_REF.supabase.co/functions/v1/admob-ssv
   ```

   Do not add an Authorization header or invent query parameters. The SDK supplies the user ID and the contact-ad session ID as SSV `user_id` and `custom_data`.
2. Set the rewarded ad's reward item name to exactly `contact_unlock` and reward amount to `1`. The database unlock flow requires two distinct verified ad transactions for a free contact view.
3. Deploy `admob-ssv` and set both `ADMOB_REWARDED_*_ID` secrets. Its public route has JWT verification disabled so AdMob can call it, but it verifies Google's signed callback before accepting a reward.
4. Rebuild the native app after adding/changing App IDs or native plugin configuration. Restart Metro after changing environment files:

   ```powershell
   npx expo run:android
   ```

   This workspace is Windows; local iOS builds require macOS/Xcode.
5. Development test ads validate ad display, but may not exercise the production SSV callback. Use AdMob's SSV test callback/tool for end-to-end verification, or a properly configured test device and real ad unit without clicking your own live ads. Verify Supabase records progress only after the signed callback arrives. An ad may close before SSV is delivered, so allow a short delay and refresh before concluding a callback failed.

## 3. Razorpay web checkout

The implemented Razorpay contact-credit checkout is **web only**. Native Android/iOS contact-credit purchases are intentionally unavailable until Apple/Google in-app billing and server receipt verification are implemented. Do not bypass this restriction by opening Razorpay from a store-distributed native app.

The server creates the Razorpay order and verifies payment before crediting the account. Current products are fixed in the backend at INR 29 for 1 credit and INR 99 for 5 credits (amounts `2900`/`9900` paise).

### A. Configure test credentials

1. Create/activate your Razorpay account and use **Test Mode** while developing.
2. In Razorpay Dashboard → **Account & Settings → API Keys** (menu labels may vary), generate a test Key ID and Key Secret.
3. Add these as Supabase Edge Function secrets, never to the app's `.env` files:

   ```text
   RAZORPAY_KEY_ID=rzp_test_...
   RAZORPAY_KEY_SECRET=...
   ```

4. Create a separate webhook secret of your choice and add it as:

   ```text
   RAZORPAY_WEBHOOK_SECRET=...
   ```

   Keep this webhook secret distinct from the Razorpay API Key Secret. Store a separate set of test and live secrets.

### B. Configure and deploy the webhook

1. In Razorpay Dashboard → **Webhooks**, add:

   ```text
   https://YOUR_PROJECT_REF.supabase.co/functions/v1/razorpay-contact-webhook
   ```

2. Subscribe to the `payment.captured` event.
3. Paste the webhook secret you chose above into Razorpay and set the exact same value in Supabase as `RAZORPAY_WEBHOOK_SECRET`.
4. Deploy `create-razorpay-contact-order`, `verify-razorpay-contact-payment`, and `razorpay-contact-webhook`. The webhook route has JWT verification disabled because Razorpay authenticates it with the signed raw-body webhook signature. The order and verify endpoints keep normal user JWT authentication.
5. Test checkout from the web app. Verify that:
   - an order is created for the signed-in user and fixed product amount;
   - only a captured payment creates a credit grant;
   - the webhook and browser verification can both arrive without duplicating credits.

Use Razorpay's test-mode checkout instructions/payment methods from its dashboard/docs. Never enter real customer card or bank details into test setup, and never use live credentials until staging tests pass.

## Supabase Edge Function setup

The functions use Supabase-provided `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` at runtime. Do not manually copy the service-role key into the app or expose it in logs.

Set only provider secrets in the staging project's **Edge Functions → Secrets** dashboard:

```text
GOOGLE_MAPS_GEOCODING_API_KEY=...
ADMOB_REWARDED_ANDROID_ID=...
ADMOB_REWARDED_IOS_ID=...
RAZORPAY_KEY_ID=...
RAZORPAY_KEY_SECRET=...
RAZORPAY_WEBHOOK_SECRET=...
```

The Google Maps key is needed by `geocode-listing`, not by Google OAuth. Restrict it to the Geocoding API in Google Cloud and monitor usage. Keep provider secrets different across staging and production.

If Supabase CLI is available, link the local project and deploy from the repository root:

```powershell
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase functions deploy geocode-listing --project-ref YOUR_PROJECT_REF
npx supabase functions deploy admob-ssv --project-ref YOUR_PROJECT_REF
npx supabase functions deploy create-razorpay-contact-order --project-ref YOUR_PROJECT_REF
npx supabase functions deploy verify-razorpay-contact-payment --project-ref YOUR_PROJECT_REF
npx supabase functions deploy razorpay-contact-webhook --project-ref YOUR_PROJECT_REF
```

Use the Supabase dashboard's secret manager instead of typing secret values into PowerShell commands or shell history. Keep `supabase/config.toml` with the project: it disables JWT verification only for the signed AdMob and Razorpay webhook callbacks. The callback handlers still validate provider signatures.

## Production and troubleshooting checklist

- Create separate staging and production Supabase projects, Google OAuth credentials/redirects, AdMob apps/units, and Razorpay credentials/webhooks.
- Confirm each build uses the intended Supabase URL and publishable key. Restart Expo after editing `.env.*`; rebuild the native app after changing native App IDs, scheme, or plugin settings.
- Test Google callback on both a local Android build and web. Common failures: wrong Google **authorized redirect URI** (it must be Supabase's `/auth/v1/callback`), missing Supabase app redirect allowlist entry, unpublished/test Google consent audience, or wrong localhost port.
- Test AdMob display with development test ads, and test SSV separately with AdMob's SSV test callback/tool. Common failures: using an App ID where an ad-unit ID is expected, missing SSV callback, wrong reward name/amount, or Supabase's allowed rewarded-unit secret not matching the callback `ad_unit`.
- Test Razorpay with test keys. Common failures: mixing test/live keys, missing `payment.captured` webhook subscription, mismatch between Razorpay and Supabase webhook secrets, or failing to deploy the Edge Functions/config.
- Do not publish native digital contact-credit purchases until StoreKit / Google Play Billing plus server-side receipt verification is implemented.
