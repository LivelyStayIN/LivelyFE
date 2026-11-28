# Lively: Supabase and integration overview

## Canonical database schema

[`schema.sql`](./schema.sql) is the project's **only canonical SQL schema file**. It combines the previous base schema and contact-access add-on in dependency order:

1. Profiles, properties, PG listings, rentals, payments, tenants, and deleted-account archive.
2. Indexes, signup/profile triggers, account deactivation/deletion, RLS, and property-image Storage policies.
3. Contact-credit grants, referrals, rewarded-ad verification records, permanent contact unlocks, purchase records, and server-side nearby search.

Run it in a staging Supabase project's SQL Editor first. It includes scheduled account deletion and requires `pg_cron` to be enabled. Although much of the SQL is written to be re-runnable, it is not a versioned Supabase CLI migration and has not been run against the live project. Back up existing data and validate on a staging clone before applying it to an existing database or production.

## Integration stack and versions

Versions below are resolved from `package-lock.json` unless otherwise noted.

| Area | Technology | Version / status |
| --- | --- | --- |
| Frontend | Expo / React Native | Expo SDK 54 (`expo` package 54.0.38); React Native 0.81.5; React 19.1.0 |
| Navigation | Expo Router | 6.0.24 |
| Language | TypeScript | 5.9.3 |
| Backend platform | Supabase | Hosted Auth, Postgres, Storage, and Edge Functions; the project's Postgres and Edge Runtime versions are selected by Supabase and cannot be determined from this source tree |
| Supabase client | `@supabase/supabase-js` | 2.109.0 |
| Authentication | Supabase Auth | Email/password and Google OAuth; Google and email/password credentials must use the same Supabase user for a shared profile |
| Local persistence | AsyncStorage | 2.2.0; used for the Supabase auth session and local-only app values, not as the source of truth for listings or contact entitlements |
| Ads | Google AdMob | `react-native-google-mobile-ads` 15.7.0; rewarded ads use server-side verification through the `admob-ssv` Edge Function |
| Geocoding | Google Maps Geocoding API | Called from the `geocode-listing` Edge Function; provider API version is managed by Google |
| Payments | Razorpay | Web checkout only for contact credits, with server-side order creation and verification. There is no Razorpay npm SDK in the app. Native Apple/Google in-app purchases are not implemented. |
| Server functions | Supabase Edge Functions | Deno/TypeScript functions in `functions/`; runtime version is managed by Supabase |
| Native builds | Expo local builds | No EAS configuration; Android builds can be run locally, while iOS builds require macOS/Xcode |

The version in `package.json` may be a semver range; the resolved numbers in this table are the lockfile versions and can change after dependency updates.

## App/backend responsibilities

- The app uses Supabase Auth for identity and the `profiles` row associated with each Auth user.
- Property and PG listing data, access policies, images, contact-credit balances, contact unlocks, referrals, and nearby-property filtering are backed by Supabase.
- Sensitive decisions—credit consumption, reward verification, contact reveal, payment confirmation, and nearby radius filtering—are handled by SQL functions and Edge Functions rather than trusted to client counters.
- Favorites, recently viewed, boosts, rental tracking, rent-payment simulations, and tenant data still have local or simulated behavior as noted in [`INTEGRATION_GUIDE.md`](./INTEGRATION_GUIDE.md).
- Store-distributed native apps must use Apple/Google billing for digital contact credits. Do not enable native pack purchases until in-app billing and server-side receipt validation are implemented.

## Setup references

- Detailed environment, OAuth, deployment, and rollout guidance: [`INTEGRATION_GUIDE.md`](./INTEGRATION_GUIDE.md).
- Provider-by-provider Google Sign-In, AdMob, Razorpay, secrets, and deployment instructions: [`PROVIDER_SETUP.md`](./PROVIDER_SETUP.md).
- Historical screen-to-table notes: [`LEGACY-Screen-to-Table-Map.docx`](./LEGACY-Screen-to-Table-Map.docx). Its earlier contact-access and Storage findings are superseded by `schema.sql` and this README.
- Supabase Edge Functions and JWT configuration are in this folder under `functions/` and `config.toml`.
- The app's public Supabase URL and publishable key belong in the project-root `.env.development.local` / `.env.production.local`; never put a service-role key or provider secret in the client.
