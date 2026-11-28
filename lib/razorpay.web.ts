import { supabase } from "@/lib/supabase";

interface RazorpayCheckoutResult {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayCheckoutOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  handler: (result: RazorpayCheckoutResult) => void | Promise<void>;
  modal: { ondismiss: () => void };
  theme: { color: string };
}

interface RazorpayCheckoutInstance {
  open: () => void;
}

interface RazorpayCheckoutConstructor {
  new (options: RazorpayCheckoutOptions): RazorpayCheckoutInstance;
}

declare global {
  interface Window {
    Razorpay?: RazorpayCheckoutConstructor;
  }
}

let checkoutScript: Promise<void> | null = null;

function loadRazorpayCheckout(): Promise<void> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return Promise.reject(new Error("Razorpay checkout requires a browser."));
  }
  if (window.Razorpay) return Promise.resolve();
  if (checkoutScript) return checkoutScript;

  checkoutScript = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => window.Razorpay
      ? resolve()
      : reject(new Error("Razorpay checkout did not initialize."));
    script.onerror = () => reject(new Error("Could not load Razorpay checkout."));
    document.head.appendChild(script);
  }).catch((error: unknown) => {
    checkoutScript = null;
    throw error;
  });
  return checkoutScript;
}

export async function purchaseContactCredits(credits: 1 | 5): Promise<void> {
  await loadRazorpayCheckout();
  const productId = credits === 1 ? "contact_credit_1" : "contact_credit_5";
  const { data: order, error: orderError } = await supabase.functions.invoke(
    "create-razorpay-contact-order",
    { body: { productId } },
  );
  if (orderError) throw new Error(`Could not create checkout order: ${orderError.message}`);
  if (
    !order ||
    typeof order.keyId !== "string" ||
    typeof order.orderId !== "string" ||
    typeof order.amount !== "number" ||
    order.currency !== "INR"
  ) {
    throw new Error("The payment service returned an invalid order.");
  }
  if (!window.Razorpay) throw new Error("Razorpay checkout is unavailable.");

  await new Promise<void>((resolve, reject) => {
    let finished = false;
    const checkout = new window.Razorpay!({
      key: order.keyId,
      amount: order.amount,
      currency: order.currency,
      name: "Lively",
      description: order.description,
      order_id: order.orderId,
      theme: { color: "#FF8A4C" },
      modal: {
        ondismiss: () => {
          if (finished) return;
          finished = true;
          reject(new Error("Payment checkout was closed before completion."));
        },
      },
      handler: async (result) => {
        if (finished) return;
        try {
          const { data, error } = await supabase.functions.invoke(
            "verify-razorpay-contact-payment",
            {
              body: {
                orderId: result.razorpay_order_id,
                paymentId: result.razorpay_payment_id,
                signature: result.razorpay_signature,
              },
            },
          );
          if (error) throw new Error(error.message);
          if (data?.verified !== true) {
            throw new Error(
              "Payment is awaiting provider capture. Credits will appear after Razorpay confirms it.",
            );
          }
          finished = true;
          resolve();
        } catch (error) {
          finished = true;
          reject(error);
        }
      },
    });
    checkout.open();
  });
}
