# Supabase integration changes

## Summary of the request

- Make PG listings use Supabase instead of local sample records.
- Explain the location and use of `.env.development.local`.
- Use local Expo builds and development; this project is not using EAS.
- Add Google sign-in with user data in the same Supabase account/profile flow as email sign-in.
- Preserve the current account deactivation and scheduled account deletion behavior.
- Explain the recent code changes.

## What changed

### Supabase authentication

- `lib/supabase.ts` uses `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (with the old anon-key variable accepted for compatibility). It persists the Supabase session in AsyncStorage. A missing project configuration is reported instead of loading demo data.
- `lib/livelyApi.ts` now implements Google OAuth using Supabase Auth and Expo's linking/browser APIs.
- The login and signup screens use actual Supabase email/password Auth. Their old simulated login and demo Google account were removed.
- `context/AppContext.tsx` restores the current Supabase session, listens to Auth changes, and uses the signed-in Supabase user ID as the account identity.
- The login screen can email a password-reset link. `app/auth/reset-password.tsx` verifies that link and sets a Lively password.
- `app/auth/callback.tsx` completes OAuth callbacks. `app.json` registers the `in.lively.app` app-link scheme.

### Google identity, profile, and account deletion

Google sign-in creates or signs into a Supabase Auth account (`auth.users`). The existing `on_auth_user_created` trigger creates that account's `public.profiles` row. The schema's profile-name fallback now also checks Google OAuth's `name` metadata.

The app does not receive or store a Google password. To support both sign-in methods, a Google user can use **Forgot or need a password?** on the login screen, open the email link, and set a separate Lively password. The email field remains the Google account's email; the password field then uses the new Lively password. Users can always continue using Google sign-in.

Account deletion remains tied to the same Supabase Auth user and profile. The existing deactivation function marks the profile; the existing scheduled job later deletes the `auth.users` account, and the schema's foreign-key cascades remove its profile and owned records. Apply the updated SQL schema so the trigger name fallback is installed. No Google password is copied into the database.

### Property and PG listings

- `context/AppContext.tsx` now loads `properties` and `pg_listings` from Supabase and exposes loading/error state.
- `lib/livelyApi.ts` maps database column names such as `room_type` to the app's `roomType`, and implements create, update-availability, and delete operations for PG listings. Owner IDs come from the authenticated Supabase session.
- PG search, detail, saved-PG resolution, and the PG owner listing screen now use Supabase-backed records.
- PG listing photos use the existing `property-images` Supabase Storage bucket and owner-folder policy.
- Local property and PG sample arrays were removed from `data/properties.ts` and `data/pgListings.ts`. Those modules now contain types and filter/format options, not sample listings.
- Home-property create/edit/delete/status operations also use the existing Supabase `properties` table. Selected photos are uploaded to Storage.

Favorites, recently viewed, boosts, rentals, rent payments, and tenant data remain local/simulated. Contact credits and contact unlocks were migrated in the follow-up described below.

## Where `.env.development.local` goes

The file belongs in the **project root**, beside `package.json`. A `.env.development.local` already exists in this workspace; edit it without sharing its contents:

```text
D:\Ritesh\Lively\FE\.env.development.local
```

If you set up a fresh copy of the project and that file is missing, create a blank one in PowerShell:

```powershell
New-Item .env.development.local -ItemType File
```

Then edit it and set the URL and publishable key from **Supabase Dashboard → Project Settings → API**:

```env
EXPO_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
```

Expo embeds `EXPO_PUBLIC_` variables in the client bundle. Use only a publishable/anon key here; never put the service-role/secret key in the app. `.env.development.local` and other `.env.*` local files are ignored by Git.

## Staging and production without EAS

Use separate Supabase projects for staging and production so test records and real user records cannot mix.

- Use staging credentials in `.env.development.local` while developing/testing.
- Put production credentials in `.env.production.local` for a local production build. This file is also Git-ignored.
- Expo CLI selects development/production env files based on `NODE_ENV`. Restart Expo after changing the selected credentials.
- This project does not use EAS; `eas.json` is not required.

Local Android development:

```powershell
npx expo run:android
```

Local Android release build, using `.env.production.local`:

```powershell
$env:NODE_ENV = "production"
npx expo run:android --variant release
Remove-Item Env:NODE_ENV
```

Changing the app URL scheme requires rebuilding the native app. Run `npx expo run:android` again after the config change. iOS local builds require macOS and Xcode.

## Supabase setup checklist

### Database and Storage

1. Select the intended staging Supabase project.
2. Run [`schema.sql`](./schema.sql) in its SQL Editor. It is the single consolidated schema for a fresh project and contains the base tables, policies, storage setup, account deletion jobs, contact credits/unlocks, referrals, and nearby search.
3. If the scheduled account-deletion jobs are needed, enable `pg_cron` as documented at the top of the SQL file before running its scheduled-jobs section.
4. Apply the consolidated schema to production only after the staging setup is verified.

The UI requires authenticated users to create listings. RLS controls reads and writes; the app key is not a substitute for the policies.

### Provider setup guides

- For detailed Google OAuth setup, including the distinction between Google's Supabase callback and the app's Supabase redirect allowlist, see [`PROVIDER_SETUP.md`](./PROVIDER_SETUP.md).
- For AdMob IDs, SSV callbacks, Razorpay test credentials/webhook, Edge Function secrets, and deployment, see [`PROVIDER_SETUP.md`](./PROVIDER_SETUP.md).

## Important scope and limitations

- Existing Google passwords cannot be imported or revealed. Google OAuth and an optional Lively password are two authentication methods for the same Supabase account.
- The app now expects real records in Supabase; the removed local listing samples are not automatically inserted into the database. Add test listings through the app or seed a development database intentionally.
- PG listing data is loaded from Supabase. The consolidated schema moves both property and PG contact access behind a server check.
- `contact_phone` is excluded from public listing reads by the consolidated schema; contact details are fetched through a server RPC after owner/unlock authorization.

## Initial assessment for the November 20 request

This section preserves the original review and design proposal. The decisions and implementation status below supersede its open questions.

### Question summary

1. Confirm that email/password login for a Google user must authenticate the same Supabase account, rather than create another Auth user/profile.
2. Replace local contact-credit and ad-preview logic with a server-controlled, expiring credit and permanent contact-unlock system.
3. Give new users 3 initial contact views; require two real rewarded ads for each free contact unlock; let a purchased credit unlock without ads.
4. Award referrers 2 one-month contact credits for each successful referred registration.
5. Keep an unlocked contact available to that user on all devices.
6. Run nearby property filtering/radius search in Supabase for a 20–25 km range and move business/security rules off the client where appropriate.
7. Integrate real Google AdMob rewarded ads and Razorpay contact-credit purchases.

### Findings from the current code

- `lib/livelyApi.ts` uses `signInWithPassword` for manual login. That operation signs into an existing email/password identity; it does not call `signUp` and does not create an account. `signupWithSupabase` is the separate account-creation operation.
- Google OAuth and email/password credentials must be attached to the same Supabase Auth user ID for a shared profile and deletion lifecycle. A Google password is never available to Lively. The Google user must set a separate Lively password through a verified password setup/recovery flow while keeping the same Supabase user. The app must not call `signUp` when a user is attempting to sign into an existing Google account.
- `components/ContactUnlockModal.tsx` currently describes two ads but its development preview calls a local function and simulates completions. It also labels credit purchases as test checkout.
- `context/AppContext.tsx` stores contact usage, unlocks, rewarded-ad counts, and paid-credit counts in AsyncStorage. Client methods can grant credit. These values can be reset or manipulated and do not sync across devices.
- `components/RazorpayModal.tsx` is an explicitly local test simulation. It creates a fake transaction ID and can simulate either payment success or failure; it is not a real Razorpay integration.
- `app/(tabs)/index.tsx` calls `getNearbyProperties` in `data/locations.ts`, which downloads the property collection then filters, calculates distances, and sorts on the device. Existing listing coordinates may be guessed from city/locality presets or a city center, so they are not adequate for accurate 20–25 km filtering.
- The original base schema had no credit ledger, referrals, verified ad rewards, contact-unlock records, or payment-order records. These are now included in the consolidated schema.
- Existing UI work includes other client-side operations, but not every UI computation belongs in the backend. Formatting, animation, temporary form state, and presentation remain frontend tasks. Authorization, credit balances, reward verification, payment confirmation, durable unlocks, and scalable location/filter queries belong on the backend.

### Proposed implementation design

#### Account identity

- Keep the login form on `signInWithPassword`; do not add fallback account creation.
- After successful Google sign-in, offer password setup for that signed-in user using Supabase Auth `updateUser({ password })`. If using email recovery instead, verify it produces the existing Auth user and never call signup as a fallback.
- Test that Google sign-in and email/password sign-in return the exact same `auth.users.id` and `profiles.id`. The profile trigger should run only at initial Auth-user creation; scheduled deletion should continue to delete that Auth user and cascade to its profile/owned data.

#### Contact credits, referrals, ads, and unlocks

- Add a server-owned credit-grant ledger. Each grant records user, source (initial signup, referral, or verified Razorpay purchase), original amount, remaining amount, grant time, and optional expiry.
- Add a durable unique contact-unlock record per viewer and listing. The record is permanent (until account deletion), which ensures a viewed contact stays unlocked across devices and repeated visits.
- Add referral codes/claims with a unique referred-user constraint. Award the inviter 2 credits only after the agreed successful-registration condition; prevent self-referral and duplicate claims.
- On initial registration, issue 3 free contact views once. For each free unlock, accept two separately verified rewarded-ad completions before consuming one eligible free credit and creating the permanent unlock.
- Purchased credits should use the same grant ledger but redeem without ads. The app must never directly grant purchased credits.
- Implement security-definer RPCs and/or Supabase Edge Functions with transactional locking, idempotency, RLS, and expiration checks. The client should request an unlock and display server-confirmed balance/results, not set its own counters.
- Keep owner contact data out of public listing responses. A backend RPC/Edge Function should return contact data only to the listing owner or to an authenticated viewer with a permanent unlock.
- For rewarded ads, show Google AdMob rewarded inventory and use server-side verification (SSV) before granting reward progress. A client callback or a 30-second timer alone is not proof of an ad view.
- For Razorpay, create orders on a trusted server, use server-held Razorpay secrets, verify checkout signatures and provider webhooks, and grant credits idempotently only after verified success. Keep test and live keys separated. Do not retain the current fake-success path in production.

#### Nearby search and other backend candidates

- Enable PostGIS in Supabase, store accurate listing points, add a spatial index, and expose an RLS-aware `get_nearby_properties` RPC accepting the user's latitude/longitude and a bounded radius (20–25 km). Apply active/status conditions and distance ordering in SQL; return only the page of results needed.
- Do not silently use city-center coordinates for a listing's exact location. Require accurate listing coordinates via a map pin or an explicitly selected geocoding solution; continue to request device location only with user permission.
- Move scalable search predicates (city, BHK, price, furnishing, available/status, pagination/order) into Supabase queries or an RPC when useful. Keep UI formatting, filter controls, and local ephemeral state in the client.
- Treat boost limits, referrals, entitlement balances, and all payment/reward outcomes as backend rules. Favorites and recently viewed can remain local until the separately requested account-sync phase, unless persistent contact history requires an unlock row.

#### Native integrations and release requirements

- AdMob's React Native SDK and Razorpay's React Native SDK include native code. This Expo project must use rebuilt native development/release apps (`npx expo run:android`), not Expo Go alone. The Windows workspace can build/test Android; local iOS builds require macOS/Xcode.
- AdMob requires an AdMob account, Android/iOS App IDs and rewarded ad-unit IDs, consent/privacy setup, and test ad units during development.
- Razorpay requires an account and test keys for development. Razorpay key secrets and webhook validation must live in Supabase Edge Function secrets or another trusted backend, never in `EXPO_PUBLIC_` variables or the app binary.
- If distributing through Google Play or Apple's App Store, confirm store billing rules for selling digital contact credits before using Razorpay for in-app credit purchases. Store policies may require their billing systems for digital goods. Distribution through private/internal APK versus public store changes the permissible payment design.

### Decisions confirmed

1. Signup and referral grants expire 30 days after grant; purchased credits do not expire.
2. Both signup and referral credits require two completed rewarded ads. Ad duration varies; the app cannot promise exactly 30 seconds.
3. A referral succeeds only after the referred account verifies its email; each new account can claim one referrer.
4. The targets are Android and iOS public stores.
5. Use Google geocoding for property location.
6. AdMob and Razorpay accounts are available. No App IDs/ad-unit IDs or secrets were supplied in chat.
7. Use Apple/Google in-app billing inside store apps. Razorpay is reserved for a separate web checkout.

## Follow-up implementation status

### Contact access, credits, and referrals

- The contact-credit, referral, contact-unlock, and nearby-search SQL is now included in [`schema.sql`](./schema.sql); it is no longer a separate follow-up script.
- New accounts receive 3 credits; the schema also grants existing profiles the one-time 3-credit allowance. Verified referrals award 2 credits to the referrer, with a unique referred-user rule and a 30-day expiry.
- Client counters and test purchase credit grants were removed. The client now refreshes balances and unlock IDs from Supabase and cannot directly create credits.
- Owner phone numbers are no longer granted in public listing read privileges. Property and PG detail screens request the phone through `get_listing_contact`, which permits the owner or a viewer with a durable unlock.
- Signup accepts an optional referral code. The Profile screen can share the user's code; Google signups can claim a code after OAuth completes.

### Rewarded ads

- Added `react-native-google-mobile-ads` with a rewarded-ad flow, Google test App IDs/unit IDs for development, server-side verification options, and the `admob-ssv` Supabase Edge Function.
- The SSV handler verifies Google's ECDSA signature, checks the configured ad unit/reward, and records unique transactions. The unlock RPC requires two server-recorded rewards before consuming a free/referral credit.
- Before production, replace the test IDs in local build environment files and set up SSV for each rewarded ad unit to call:
  `https://YOUR_PROJECT_REF.supabase.co/functions/v1/admob-ssv`
- Set the AdMob reward item to `contact_unlock` with amount `1`. Client-side reward callbacks alone do not add credits.

### Nearby search and geocoding

- The home screen now calls Supabase `get_nearby_properties`; the server applies the active-listing filter, bounding-box prefilter, distance calculation, distance ordering, and result limit. The previous client-side nearby filter and city-center coordinate fallback were removed.
- Listing create/edit calls the authenticated `geocode-listing` Edge Function. It currently geocodes the entered locality and city and stores only coordinates. This is locality-level accuracy, not a property-door pin; closer matching needs a more precise private address/landmark input or owner map pin.
- Set `GOOGLE_MAPS_GEOCODING_API_KEY` in Supabase Edge Function secrets. Do not put that key in an `EXPO_PUBLIC_` variable.

### Payments and store releases

- The app no longer uses the fake Razorpay modal to add contact credits. Razorpay order creation, signature/payment verification, and a signed `payment.captured` webhook are implemented as Supabase Edge Functions for the separate web checkout. Razorpay secrets stay in Supabase.
- Razorpay contact checkout is exposed only on web; Android/iOS builds do not launch an external Razorpay flow for digital credits.
- **Apple/Google in-app purchase SDK and receipt verification are not implemented yet.** The native contact-pack UI explicitly says checkout is unavailable and cannot grant credits until store product IDs and trusted server receipt verification are configured. Do not publish paid contact credits as available until this is completed.
- The current Razorpay endpoints do not alter the separate local test checkout still shown for rent-payment simulation.

### Configuration and rollout

1. Run [`schema.sql`](./schema.sql) in staging first. If the project already has tables/data, back it up and test this consolidated, re-runnable script on a staging clone before applying it to production. It has not been executed against your live Supabase project.
2. Deploy `geocode-listing`, `admob-ssv`, `create-razorpay-contact-order`, `verify-razorpay-contact-payment`, and `razorpay-contact-webhook`.
3. In Supabase Edge Function secrets, configure `GOOGLE_MAPS_GEOCODING_API_KEY`, `ADMOB_REWARDED_ANDROID_ID`, `ADMOB_REWARDED_IOS_ID`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET`. Supabase supplies its URL/service environment variables to deployed functions.
4. In Razorpay Dashboard, register the webhook URL `https://YOUR_PROJECT_REF.supabase.co/functions/v1/razorpay-contact-webhook` for `payment.captured` and use the same webhook secret in Supabase.
5. Put AdMob App IDs and rewarded ad-unit IDs in `.env.development.local` / `.env.production.local`; these identifiers are public, but use the production IDs only in production builds. Do not put provider secrets in those files.
6. Rebuild native binaries with `npx expo run:android` after adding the AdMob native module. Expo Go is not sufficient. Local iOS builds require macOS/Xcode; this Windows workspace cannot build iOS.
7. For public store release, implement and validate StoreKit/Google Play Billing receipt verification first. No EAS is required.

### Remaining backend work and validation

- Boost cooldowns/limits are still local and the boost ads are still simulated; they should not be treated as verified boosts or commercial entitlements. Favorites, recently viewed, rentals, rent payments, and tenant data also remain local.
- Google geocoding is based only on locality/city until the listing form collects a more precise location. Nearby distance is server-computed but inherits that coordinate precision.
- TypeScript validation passed after the current code changes. No Supabase credentials were available to execute the SQL or live-test OAuth, geocoding, AdMob SSV, Razorpay, or store billing.
