import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return jsonResponse({ error: "Method not allowed." }, 405);
  }

  const authorization = request.headers.get("Authorization");
  if (!authorization) return jsonResponse({ error: "Sign in is required." }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const geocodingKey = Deno.env.get("GOOGLE_MAPS_GEOCODING_API_KEY");
  if (!supabaseUrl || !anonKey || !geocodingKey) {
    return jsonResponse({ error: "The listing geocoding service is not configured." }, 503);
  }

  const authClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData, error: authError } = await authClient.auth.getUser();
  if (authError || !userData.user) {
    return jsonResponse({ error: "Sign in with a valid account." }, 401);
  }

  let payload: { city?: unknown; locality?: unknown };
  try {
    payload = await request.json();
  } catch {
    return jsonResponse({ error: "Invalid request body." }, 400);
  }
  const city = typeof payload.city === "string" ? payload.city.trim() : "";
  const locality = typeof payload.locality === "string" ? payload.locality.trim() : "";
  if (!city || !locality || city.length > 100 || locality.length > 150) {
    return jsonResponse({ error: "Enter a valid city and locality." }, 400);
  }

  const url = new URL("https://maps.googleapis.com/maps/api/geocode/json");
  url.searchParams.set("address", `${locality}, ${city}, India`);
  url.searchParams.set("key", geocodingKey);

  const geocodeResponse = await fetch(url);
  if (!geocodeResponse.ok) {
    return jsonResponse({ error: "The geocoding provider could not be reached." }, 502);
  }
  const result = await geocodeResponse.json();
  if (result.status !== "OK" || !Array.isArray(result.results) || !result.results[0]) {
    return jsonResponse({ error: "No coordinates were found for that locality." }, 422);
  }

  const location = result.results[0].geometry?.location;
  if (
    typeof location?.lat !== "number" ||
    typeof location?.lng !== "number" ||
    location.lat < -90 ||
    location.lat > 90 ||
    location.lng < -180 ||
    location.lng > 180
  ) {
    return jsonResponse({ error: "The geocoding provider returned invalid coordinates." }, 502);
  }

  return jsonResponse({ latitude: location.lat, longitude: location.lng });
});
