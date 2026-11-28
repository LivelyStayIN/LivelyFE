import { createClient } from "npm:@supabase/supabase-js@2";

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

async function verifyWebhookSignature(
  body: string,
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
    await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body)),
  );
  return constantTimeEqual(bytesToHex(digest), suppliedSignature.toLowerCase());
}

Deno.serve(async (request: Request) => {
  if (request.method !== "POST") return new Response("Method not allowed.", { status: 405 });
  const webhookSecret = Deno.env.get("RAZORPAY_WEBHOOK_SECRET");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const signature = request.headers.get("x-razorpay-signature");
  if (!webhookSecret || !supabaseUrl || !serviceRoleKey) {
    return new Response("Razorpay webhook is not configured.", { status: 503 });
  }
  if (!signature) return new Response("Missing Razorpay signature.", { status: 401 });

  const rawBody = await request.text();
  if (!(await verifyWebhookSignature(rawBody, signature, webhookSecret))) {
    return new Response("Invalid Razorpay signature.", { status: 401 });
  }

  let event: {
    event?: string;
    payload?: {
      payment?: {
        entity?: {
          id?: string;
          order_id?: string;
          amount?: number;
          currency?: string;
          status?: string;
        };
      };
    };
  };
  try {
    event = JSON.parse(rawBody);
  } catch {
    return new Response("Invalid webhook body.", { status: 400 });
  }
  if (event.event !== "payment.captured") return new Response("Event ignored.", { status: 200 });

  const payment = event.payload?.payment?.entity;
  if (
    !payment?.id ||
    !payment.order_id ||
    payment.status !== "captured" ||
    payment.currency !== "INR"
  ) {
    return new Response("Invalid captured payment.", { status: 400 });
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: order, error: orderError } = await adminClient
    .from("contact_razorpay_orders")
    .select("order_id,user_id,product_id,credits,amount_minor,status")
    .eq("order_id", payment.order_id)
    .maybeSingle();
  if (orderError) return new Response("Could not load payment order.", { status: 500 });
  if (!order) return new Response("Payment order not found.", { status: 404 });
  if (payment.amount !== order.amount_minor) {
    return new Response("Payment amount does not match order.", { status: 400 });
  }
  if (order.status === "paid") return new Response("Already processed.", { status: 200 });

  const { error: grantError } = await adminClient.rpc("record_contact_store_purchase", {
    p_user_id: order.user_id,
    p_platform: "razorpay",
    p_product_id: order.product_id,
    p_provider_transaction_id: payment.id,
    p_credits: order.credits,
    p_amount_minor: order.amount_minor,
  });
  if (grantError) return new Response("Could not record verified purchase.", { status: 500 });

  const { error: updateError } = await adminClient
    .from("contact_razorpay_orders")
    .update({ payment_id: payment.id, status: "paid", paid_at: new Date().toISOString() })
    .eq("order_id", payment.order_id);
  if (updateError) return new Response("Could not update payment order.", { status: 500 });
  return new Response("Purchase processed.", { status: 200 });
});
