import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { PAYMENT_PROOF_BUCKET } from "@/lib/storage/constants";

type ProofLookup =
  | { ok: true; path: string }
  | { ok: false; status: number; error: string };

export async function getPaymentProofPath(paymentId: number): Promise<ProofLookup> {
  const admin = getSupabaseAdminClient();
  const { data, error } = await admin
    .from("payments")
    .select("payment_id, payment_proof")
    .eq("payment_id", paymentId)
    .maybeSingle();

  if (error) {
    return { ok: false, status: 500, error: "Could not load the payment record." };
  }
  if (!data) {
    return { ok: false, status: 404, error: "Payment not found." };
  }

  const raw = typeof data.payment_proof === "string" ? data.payment_proof.trim() : "";
  if (!raw) {
    return {
      ok: false,
      status: 404,
      error: "No payment screenshot is attached to this payment.",
    };
  }
  if (/^https?:\/\//i.test(raw)) {
    return {
      ok: false,
      status: 422,
      error: "This payment has an invalid proof reference. Ask the resident to resubmit the screenshot.",
    };
  }
  if (raw.startsWith("/") || raw.includes("..") || raw.includes("\\")) {
    return {
      ok: false,
      status: 422,
      error: "The stored payment screenshot path is invalid.",
    };
  }

  return { ok: true, path: raw };
}

export async function createPaymentProofSignedUrl(
  paymentId: number,
  expiresInSeconds = 180
): Promise<{ ok: true; url: string; expiresIn: number } | { ok: false; status: number; error: string }> {
  const proof = await getPaymentProofPath(paymentId);
  if (!proof.ok) return proof;

  const admin = getSupabaseAdminClient();
  const { data, error } = await admin.storage
    .from(PAYMENT_PROOF_BUCKET)
    .createSignedUrl(proof.path, expiresInSeconds);

  if (error || !data?.signedUrl) {
    if (error) console.error("payment-proof signed URL error:", error.message);
    return {
      ok: false,
      status: 404,
      error: "The payment screenshot is unavailable or missing from storage.",
    };
  }

  return { ok: true, url: data.signedUrl, expiresIn: expiresInSeconds };
}
