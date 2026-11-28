import { Property } from "@/data/properties";
import { GenderType, PGListing, RoomType } from "@/data/pgListings";
import { NearbyProperty, UserLocation } from "@/data/locations";
import { assertSupabaseConfigured, supabase } from "@/lib/supabase";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { Platform } from "react-native";

WebBrowser.maybeCompleteAuthSession();

let pendingAuthCodeExchange: { code: string; promise: Promise<void> } | null = null;

export function exchangeAuthCode(code: string): Promise<void> {
  if (pendingAuthCodeExchange?.code === code) return pendingAuthCodeExchange.promise;

  const promise = (async () => {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) throw error;
  })();
  pendingAuthCodeExchange = { code, promise };

  const clearPending = () => {
    if (pendingAuthCodeExchange?.promise === promise) pendingAuthCodeExchange = null;
  };
  void promise.then(clearPending, clearPending);

  return promise;
}

export type ListingType = "rent" | "sell";

export interface AuthUserPayload {
  name: string;
  email: string;
  password: string;
  phone?: string;
  referralCode?: string;
}

export async function loginWithSupabase(payload: Pick<AuthUserPayload, "email" | "password">) {
  assertSupabaseConfigured();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: payload.email,
    password: payload.password,
  });

  if (error) throw error;
  return data.user;
}

export async function signupWithSupabase(payload: AuthUserPayload) {
  assertSupabaseConfigured();
  const { data, error } = await supabase.auth.signUp({
    email: payload.email,
    password: payload.password,
    options: {
      data: {
        full_name: payload.name,
        phone: payload.phone ?? "",
        referral_code: payload.referralCode?.trim().toUpperCase() ?? "",
      },
    },
  });

  if (error) throw error;
  return { user: data.user, session: data.session };
}

export async function signInWithGoogle(referralCode?: string): Promise<boolean> {
  assertSupabaseConfigured();
  const normalizedReferral = referralCode?.trim().toUpperCase();
  const redirectTo = Linking.createURL("auth/callback", {
    queryParams: normalizedReferral ? { referral: normalizedReferral } : undefined,
  });
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo,
      skipBrowserRedirect: Platform.OS !== "web",
    },
  });
  if (error) throw error;
  if (!data.url) throw new Error("Supabase did not return a Google sign-in URL.");
  if (Platform.OS === "web") return false;

  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type === "cancel" || result.type === "dismiss") return false;
  if (result.type !== "success") {
    throw new Error("Google sign-in did not complete.");
  }

  const { queryParams } = Linking.parse(result.url);
  const oauthError =
    typeof queryParams?.error_description === "string"
      ? queryParams.error_description
      : typeof queryParams?.error === "string"
        ? queryParams.error
        : null;
  if (oauthError) throw new Error(oauthError);

  const code = queryParams?.code;
  if (typeof code !== "string") {
    throw new Error("Google sign-in returned without an authorization code.");
  }

  await exchangeAuthCode(code);
  if (normalizedReferral) await claimReferralWithSupabase(normalizedReferral);
  return true;
}

export async function claimReferralWithSupabase(referralCode: string): Promise<boolean> {
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc("claim_my_referral", {
    p_referral_code: referralCode.trim().toUpperCase(),
  });
  if (error) throw error;
  return data === true;
}

export async function sendPasswordResetEmail(email: string): Promise<void> {
  assertSupabaseConfigured();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: Linking.createURL("auth/reset-password"),
  });
  if (error) throw error;
}

export async function setAccountPassword(password: string): Promise<void> {
  assertSupabaseConfigured();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
}

interface PropertyRow extends Omit<Property, "contact_phone"> {
  created_at: string;
  updated_at: string;
}

const PROPERTY_SELECT =
  "id,owner_id,title,listing_type,city,locality,bhk,price,area_sqft,furnishing,amenities,description,owner_name,image,extra_images,latitude,longitude,status,created_at,updated_at";
const PG_SELECT =
  "id,owner_id,name,city,locality,price,room_type,gender,available,description,owner_name,image,amenities,created_at";

function mapProperty(row: PropertyRow): Property {
  return {
    id: row.id,
    owner_id: row.owner_id,
    title: row.title,
    listing_type: row.listing_type,
    city: row.city,
    locality: row.locality,
    bhk: row.bhk,
    price: Number(row.price),
    area_sqft: Number(row.area_sqft ?? 0),
    furnishing: row.furnishing,
    amenities: row.amenities ?? [],
    description: row.description ?? "",
    contact_phone: "",
    owner_name: row.owner_name,
    image: row.image ?? "",
    extra_images: row.extra_images ?? [],
    status: row.status ?? "active",
    latitude: row.latitude,
    longitude: row.longitude,
  };
}

export async function getProperties(): Promise<Property[]> {
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from("properties")
    .select(PROPERTY_SELECT)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return ((data ?? []) as PropertyRow[]).map(mapProperty);
}

interface PGListingRow {
  id: string;
  owner_id: string;
  name: string;
  city: string;
  locality: string;
  price: number | string;
  room_type: string;
  gender: string;
  amenities: string[] | null;
  available: boolean;
  image: string | null;
  owner_name: string;
  description: string | null;
}

function mapPGListing(row: PGListingRow): PGListing {
  return {
    id: row.id,
    owner_id: row.owner_id,
    name: row.name,
    city: row.city,
    locality: row.locality,
    price: Number(row.price),
    roomType: row.room_type as RoomType,
    gender: row.gender as GenderType,
    amenities: row.amenities ?? [],
    available: row.available,
    image: row.image ?? "",
    owner_name: row.owner_name,
    contact_phone: "",
    description: row.description ?? "",
  };
}

export async function getPGListings(): Promise<PGListing[]> {
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from("pg_listings")
    .select(PG_SELECT)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return ((data ?? []) as PGListingRow[]).map(mapPGListing);
}

export async function createPGListing(listing: PGListing): Promise<PGListing> {
  assertSupabaseConfigured();
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!userData.user) throw new Error("Sign in to create a PG listing.");

  const { id: _id, owner_id: _ownerId, roomType, ...values } = listing;
  const { data, error } = await supabase
    .from("pg_listings")
    .insert({
      ...values,
      owner_id: userData.user.id,
      room_type: roomType,
    })
    .select(PG_SELECT)
    .single();
  if (error) throw error;
  return { ...mapPGListing(data as PGListingRow), contact_phone: listing.contact_phone };
}

export async function updatePGAvailability(listingId: string, available: boolean): Promise<void> {
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from("pg_listings")
    .update({ available })
    .eq("id", listingId)
    .select("id")
    .single();
  if (error) throw error;
  if (!data) throw new Error("The PG listing could not be found.");
}

export async function deletePGListing(listingId: string): Promise<void> {
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from("pg_listings")
    .delete()
    .eq("id", listingId)
    .select("id")
    .single();
  if (error) throw error;
  if (!data) throw new Error("The PG listing could not be found.");
}

export async function createProperty(property: Property): Promise<Property> {
  assertSupabaseConfigured();
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!userData.user) throw new Error("Sign in to create a property listing.");

  const coordinates = await geocodeProperty(property.city, property.locality);
  const { id: _id, owner_id: _ownerId, ...values } = property;
  const { data, error } = await supabase
    .from("properties")
    .insert({ ...values, ...coordinates, owner_id: userData.user.id })
    .select(PROPERTY_SELECT)
    .single();
  if (error) throw error;
  return { ...mapProperty(data as PropertyRow), contact_phone: property.contact_phone };
}

export async function updateProperty(property: Property): Promise<Property> {
  assertSupabaseConfigured();
  const coordinates = await geocodeProperty(property.city, property.locality);
  const { id, owner_id: _ownerId, ...values } = property;
  const { data, error } = await supabase
    .from("properties")
    .update({ ...values, ...coordinates })
    .eq("id", id)
    .select(PROPERTY_SELECT)
    .single();
  if (error) throw error;
  return { ...mapProperty(data as PropertyRow), contact_phone: property.contact_phone };
}

async function geocodeProperty(
  city: string,
  locality: string
): Promise<{ latitude: number; longitude: number }> {
  const { data, error } = await supabase.functions.invoke("geocode-listing", {
    body: { city, locality },
  });
  if (error) throw new Error(`Could not geocode this listing: ${error.message}`);
  if (
    !data ||
    typeof data.latitude !== "number" ||
    typeof data.longitude !== "number"
  ) {
    throw new Error("The geocoding service did not return valid listing coordinates.");
  }
  return { latitude: data.latitude, longitude: data.longitude };
}

export async function getNearbyProperties(
  location: UserLocation,
  radiusKm = 20
): Promise<NearbyProperty[]> {
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc("get_nearby_properties", {
    p_latitude: location.latitude,
    p_longitude: location.longitude,
    p_radius_km: radiusKm,
    p_limit: 100,
  });
  if (error) throw error;
  return ((data ?? []) as Array<PropertyRow & { distance_km: number }>).map((row) => ({
    property: mapProperty(row),
    distanceKm: Number(row.distance_km),
  }));
}

export type ContactListingType = "property" | "pg";

export interface ContactEntitlements {
  freeCreditsRemaining: number;
  purchasedCreditsRemaining: number;
  unlockedContactKeys: string[];
}

export async function getContactEntitlements(): Promise<ContactEntitlements> {
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc("get_contact_entitlements").single();
  if (error) throw error;
  const row = data as {
    free_credits_remaining: number;
    purchased_credits_remaining: number;
    unlocked_property_ids: string[];
    unlocked_pg_ids: string[];
  };
  return {
    freeCreditsRemaining: Number(row.free_credits_remaining),
    purchasedCreditsRemaining: Number(row.purchased_credits_remaining),
    unlockedContactKeys: [
      ...(row.unlocked_property_ids ?? []).map((id) => `property:${id}`),
      ...(row.unlocked_pg_ids ?? []).map((id) => `pg:${id}`),
    ],
  };
}

export async function getListingContact(
  listingType: ContactListingType,
  listingId: string
): Promise<string> {
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc("get_listing_contact", {
    p_listing_type: listingType,
    p_listing_id: listingId,
  });
  if (error) throw error;
  if (typeof data !== "string" || !data.trim()) {
    throw new Error("The listing did not provide a contact phone number.");
  }
  return data;
}

export async function beginContactAdSession(
  listingType: ContactListingType,
  listingId: string
): Promise<string> {
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc("begin_contact_ad_session", {
    p_listing_type: listingType,
    p_listing_id: listingId,
  });
  if (error) throw error;
  if (typeof data !== "string") throw new Error("Could not start the rewarded-ad session.");
  return data;
}

export async function getContactAdProgress(
  listingType: ContactListingType,
  listingId: string
): Promise<number> {
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc("get_contact_ad_progress", {
    p_listing_type: listingType,
    p_listing_id: listingId,
  });
  if (error) throw error;
  return Number(data ?? 0);
}

export async function completeContactUnlockAfterAds(
  listingType: ContactListingType,
  listingId: string
): Promise<boolean> {
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc("complete_contact_unlock_after_ads", {
    p_listing_type: listingType,
    p_listing_id: listingId,
  });
  if (error) throw error;
  return data === true;
}

export async function redeemPurchasedContactCredit(
  listingType: ContactListingType,
  listingId: string
): Promise<boolean> {
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc("redeem_purchased_contact_credit", {
    p_listing_type: listingType,
    p_listing_id: listingId,
  });
  if (error) throw error;
  return data === true;
}

export async function getMyReferralCode(): Promise<string> {
  assertSupabaseConfigured();
  const { data, error } = await supabase.rpc("get_my_referral_code");
  if (error) throw error;
  if (typeof data !== "string" || !data) throw new Error("Could not load your referral code.");
  return data;
}

export async function updatePropertyStatus(propertyId: string, status: Property["status"]) {
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from("properties")
    .update({ status })
    .eq("id", propertyId)
    .select("id")
    .single();
  if (error) throw error;
  return data;
}

export async function deleteProperty(propertyId: string) {
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from("properties")
    .delete()
    .eq("id", propertyId)
    .select("id")
    .single();
  if (error) throw error;
  return data;
}

export async function uploadPropertyImages(
  uris: string[],
  userId: string
): Promise<string[]> {
  assertSupabaseConfigured();
  const bucket = supabase.storage.from("property-images");

  return Promise.all(
    uris.map(async (uri) => {
      if (!/^(file|content|blob|data):/i.test(uri)) return uri;

      const response = await fetch(uri);
      if (!response.ok) {
        throw new Error("A selected property photo could not be read.");
      }

      const file = await response.blob();
      const mimeType = file.type || "image/jpeg";
      const extension = mimeType.split("/")[1]?.replace("jpeg", "jpg") || "jpg";
      const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2)}.${extension}`;
      const { error } = await bucket.upload(path, file, {
        contentType: mimeType,
        upsert: false,
      });
      if (error) throw error;

      return bucket.getPublicUrl(path).data.publicUrl;
    })
  );
}

export async function getRentals(userId: string) {
  assertSupabaseConfigured();
  const { data, error } = await supabase.from("rentals").select("*").eq("user_id", userId).order("created_at", { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function createRental(rental: Record<string, unknown>) {
  assertSupabaseConfigured();
  const { data, error } = await supabase.from("rentals").insert(rental).select().single();
  if (error) throw error;
  return data;
}

export async function getTenantInfo(propertyId: string) {
  assertSupabaseConfigured();
  const { data, error } = await supabase.from("property_tenants").select("*").eq("property_id", propertyId).maybeSingle();
  if (error) throw error;
  return data;
}

export async function upsertTenantInfo(propertyId: string, payload: Record<string, unknown>) {
  assertSupabaseConfigured();
  const { data, error } = await supabase
    .from("property_tenants")
    .upsert({ property_id: propertyId, ...payload }, { onConflict: "property_id" })
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function getProfile(userId: string) {
  assertSupabaseConfigured();
  const { data, error } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
  if (error) throw error;
  return data;
}
