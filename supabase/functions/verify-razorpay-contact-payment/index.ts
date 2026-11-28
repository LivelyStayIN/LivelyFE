import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function respond(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function constantTimeEqual(left: string, right: string): boolean {
  if (left.length !== right.length) return false;
  let result = 0;
  for (let index = 0; index < left.length; index += 1) {
    result |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return result === 0;
}

async function verifyCheckoutSignature(
  orderId: string,
  paymentId: string,
  suppliedSignature: string,
  secret: string,
): Promise<boolean> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const digest = new Uint8Array(
    await crypto.subtle.sign(
      "HMAC",
      key,
      new TextEncoder().encode(`${orderId}|${paymentId}`),
    ),
  );
  return constantTimeEqual(bytesToHex(digest), suppliedSignature.toLowerCase());
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return respond({ error: "Method not allowed." }, 405);

  const authorization = request.headers.get("Authorization");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const razorpayKeyId = Deno.env.get("RAZORPAY_KEY_ID");
  const razorpayKeySecret = Deno.env.get("RAZORPAY_KEY_SECRET");
  if (!authorization) return respond({ error: "Sign in is required." }, 401);
  if (!supabaseUrl || !anonKey || !serviceRoleKey || !razorpayKeyId || !razorpayKeySecret) {
    return respond({ error: "Razorpay payment verification is not configured." }, 503);
  }

  const authClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData, error: authError } = await authClient.auth.getUser();
  if (authError || !userData.user) return respond({ error: "Sign in with a valid account." }, 401);

  let payload: { orderId?: unknown; paymentId?: unknown; signature?: unknown };
  try {
    payload = await request.json();
  } catch {
    return respond({ error: "Invalid request body." }, 400);
  }
  const { orderId, paymentId, signature } = payload;
  if (
    typeof orderId !== "string" ||
    typeof paymentId !== "string" ||
    typeof signature !== "string"
  ) {
    return respond({ error: "Missing Razorpay payment details." }, 400);
  }
  if (!(await verifyCheckoutSignature(orderId, paymentId, signature, razorpayKeySecret))) {
    return respond({ error: "Razorpay payment signature is invalid." }, 401);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: order, error: orderError } = await adminClient
    .from("contact_razorpay_orders")
    .select("order_id,user_id,product_id,credits,amount_minor,status")
    .eq("order_id", orderId)
    .eq("user_id", userData.user.id)
    .maybeSingle();
  if (orderError) return respond({ error: "Could not validate the payment order." }, 500);
  if (!order) return respond({ error: "Payment order was not found for this account." }, 404);
  if (order.status === "paid") return respond({ verified: true, alreadyProcessed: true });

  const paymentResponse = await fetch(`https://api.razorpay.com/v1/payments/${paymentId}`, {
    headers: {
      Authorization: `Basic ${btoa(`${razorpayKeyId}:${razorpayKeySecret}`)}`,
    },
  });
  if (!paymentResponse.ok) return respond({ error: "Could not verify the Razorpay payment." }, 502);
  const payment = await paymentResponse.json();
  if (
    payment.order_id !== orderId ||
    payment.amount !== order.amount_minor ||
    payment.currency !== "INR"
  ) {
    return respond({ error: "Payment details do not match the order." }, 400);
  }
  if (payment.status !== "captured") {
    return respond({ verified: false, pendingCapture: true }, 202);
  }

  const { error: grantError } = await adminClient.rpc("record_contact_store_purchase", {
    p_user_id: userData.user.id,
    p_platform: "razorpay",
    p_product_id: order.product_id,
    p_provider_transaction_id: paymentId,
    p_credits: order.credits,
    p_amount_minor: order.amount_minor,
  });
  if (grantError) return respond({ error: "Payment was verified, but credits were not recorded." }, 500);

  const { error: updateError } = await adminClient
    .from("contact_razorpay_orders")
    .update({ payment_id: paymentId, status: "paid", paid_at: new Date().toISOString() })
    .eq("order_id", orderId)
    .eq("user_id", userData.user.id);
  if (updateError) return respond({ error: "Payment was verified, but the order status was not saved." }, 500);
  return respond({ verified: true });
});
