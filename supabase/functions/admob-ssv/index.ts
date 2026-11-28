import { createClient } from "npm:@supabase/supabase-js@2";

interface GoogleVerifierKeys {
  keys: Array<{ keyId: number; pem: string }>;
}

let cachedKeys: GoogleVerifierKeys | null = null;
let keysFetchedAt = 0;

function decodeBase64Url(value: string): Uint8Array {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
  return Uint8Array.from(atob(padded), (character) => character.charCodeAt(0));
}

function decodeDerEcdsaSignature(signature: Uint8Array): Uint8Array {
  if (signature.length === 64) return signature;
  if (signature.length < 8 || signature[0] !== 0x30) {
    throw new Error("Invalid ECDSA signature encoding.");
  }

  let offset = 2;
  const readInteger = (): Uint8Array => {
    if (signature[offset] !== 0x02) throw new Error("Invalid ECDSA signature integer.");
    const length = signature[offset + 1];
    offset += 2;
    const value = signature.slice(offset, offset + length);
    offset += length;
    let first = 0;
    while (first < value.length - 32 && value[first] === 0) first += 1;
    const unsigned = value.slice(first);
    if (unsigned.length > 32) throw new Error("Invalid ECDSA signature integer size.");
    const padded = new Uint8Array(32);
    padded.set(unsigned, 32 - unsigned.length);
    return padded;
  };

  const r = readInteger();
  const s = readInteger();
  if (offset > signature.length) throw new Error("Invalid ECDSA signature length.");
  const raw = new Uint8Array(64);
  raw.set(r, 0);
  raw.set(s, 32);
  return raw;
}

async function getVerifierKey(keyId: number): Promise<CryptoKey> {
  if (!cachedKeys || Date.now() - keysFetchedAt > 60 * 60 * 1000) {
    const response = await fetch("https://www.gstatic.com/admob/reward/verifier-keys.json");
    if (!response.ok) throw new Error("Could not retrieve AdMob verification keys.");
    cachedKeys = await response.json();
    keysFetchedAt = Date.now();
  }

  const pem = cachedKeys.keys.find((key) => key.keyId === keyId)?.pem;
  if (!pem) throw new Error("Unknown AdMob verification key.");
  const body = pem.replace(/-----BEGIN PUBLIC KEY-----|-----END PUBLIC KEY-----|\s/g, "");
  const spki = Uint8Array.from(atob(body), (character) => character.charCodeAt(0));
  return crypto.subtle.importKey(
    "spki",
    spki,
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["verify"],
  );
}

async function verifyCallback(url: URL): Promise<boolean> {
  const rawQuery = url.search.slice(1);
  const signatureIndex = rawQuery.indexOf("&signature=");
  if (signatureIndex < 0) return false;
  const signedQuery = rawQuery.slice(0, signatureIndex);
  const signature = url.searchParams.get("signature");
  const keyId = Number(url.searchParams.get("key_id"));
  if (!signature || !Number.isSafeInteger(keyId)) return false;

  const key = await getVerifierKey(keyId);
  return crypto.subtle.verify(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    decodeDerEcdsaSignature(decodeBase64Url(signature)),
    new TextEncoder().encode(signedQuery),
  );
}

Deno.serve(async (request: Request) => {
  if (request.method !== "GET") return new Response("Method not allowed.", { status: 405 });

  const url = new URL(request.url);
  try {
    if (!(await verifyCallback(url))) {
      return new Response("Invalid AdMob signature.", { status: 401 });
    }
  } catch {
    return new Response("Could not verify AdMob callback.", { status: 400 });
  }

  const sessionId = url.searchParams.get("custom_data");
  const userId = url.searchParams.get("user_id");
  const transactionId = url.searchParams.get("transaction_id");
  const rewardItem = url.searchParams.get("reward_item");
  const rewardAmount = Number(url.searchParams.get("reward_amount"));
  const adUnit = url.searchParams.get("ad_unit");
  const allowedUnits = [
    Deno.env.get("ADMOB_REWARDED_ANDROID_ID"),
    Deno.env.get("ADMOB_REWARDED_IOS_ID"),
  ]
    .filter((value): value is string => Boolean(value))
    .map((value) => value.split("/").pop());

  if (
    !sessionId ||
    !userId ||
    !transactionId ||
    !adUnit ||
    !allowedUnits.includes(adUnit) ||
    rewardItem !== "contact_unlock" ||
    rewardAmount !== 1
  ) {
    return new Response("Invalid AdMob reward parameters.", { status: 400 });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    return new Response("AdMob reward service is not configured.", { status: 503 });
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await adminClient.rpc("record_verified_admob_reward", {
    p_session_id: sessionId,
    p_transaction_id: transactionId,
    p_user_id: userId,
  });
  if (error) return new Response("Could not record AdMob reward.", { status: 500 });
  if (data !== true) return new Response("AdMob reward was already processed or expired.", { status: 409 });
  return new Response("Reward recorded.", { status: 200 });
});
