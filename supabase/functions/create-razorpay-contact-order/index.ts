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
    return respond({ error: "Razorpay contact checkout is not configured." }, 503);
  }

  const authClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData, error: authError } = await authClient.auth.getUser();
  if (authError || !userData.user) return respond({ error: "Sign in with a valid account." }, 401);

  let productId: unknown;
  try {
    ({ productId } = await request.json());
  } catch {
    return respond({ error: "Invalid request body." }, 400);
  }
  const products = {
    contact_credit_1: { credits: 1, amount: 2900 },
    contact_credit_5: { credits: 5, amount: 9900 },
  } as const;
  if (typeof productId !== "string" || !(productId in products)) {
    return respond({ error: "Unknown contact-credit product." }, 400);
  }
  const product = products[productId as keyof typeof products];

  const razorpayResponse = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: {
      Authorization: `Basic ${btoa(`${razorpayKeyId}:${razorpayKeySecret}`)}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount: product.amount,
      currency: "INR",
      receipt: crypto.randomUUID(),
      notes: {
        user_id: userData.user.id,
        product_id: productId,
        credits: String(product.credits),
      },
    }),
  });
  if (!razorpayResponse.ok) {
    return respond({ error: "Razorpay could not create the payment order." }, 502);
  }
  const razorpayOrder = await razorpayResponse.json();
  if (
    typeof razorpayOrder.id !== "string" ||
    razorpayOrder.amount !== product.amount ||
    razorpayOrder.currency !== "INR"
  ) {
    return respond({ error: "Razorpay returned an invalid order." }, 502);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error: saveError } = await adminClient.from("contact_razorpay_orders").insert({
    order_id: razorpayOrder.id,
    user_id: userData.user.id,
    product_id: productId,
    credits: product.credits,
    amount_minor: product.amount,
  });
  if (saveError) return respond({ error: "Could not save the payment order." }, 500);

  return respond({
    keyId: razorpayKeyId,
    orderId: razorpayOrder.id,
    amount: product.amount,
    currency: "INR",
    description: `${product.credits} Lively contact credit${product.credits === 1 ? "" : "s"}`,
  });
});
