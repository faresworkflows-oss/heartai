import { supabase } from "./supabase";

const paymentsUrl = (import.meta.env.VITE_PAYMENTS_URL ?? "").replace(/\/$/, "");

/** True when real Square checkout is configured for this build. */
export const paymentsEnabled = Boolean(paymentsUrl) && supabase !== null;

/**
 * Asks the payments service for a Square checkout link for this credit pack.
 * The price is decided by the server from the database; credits are added only
 * by Square's signed webhook after the payment completes.
 */
export async function startCheckout(packageId: string): Promise<string> {
  if (!supabase || !paymentsUrl) throw new Error("Checkout isn't available yet.");
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Please sign in first.");

  const response = await fetch(`${paymentsUrl}/checkout`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ package_id: packageId }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || typeof body.url !== "string") {
    throw new Error(typeof body.detail === "string" ? body.detail : "Checkout is unavailable right now. Please try again.");
  }
  return body.url;
}
