import { randomUUID } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  PAYMENT_PROOF_BUCKET,
  PAYMENT_PROOF_MAX_BYTES,
  PAYMENT_PROOF_MIME_TYPES,
  type PaymentProofMimeType,
} from "./constants";

const EXTENSION_BY_MIME: Record<PaymentProofMimeType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

type ImageValidation =
  | {
      ok: true;
      buffer: Buffer;
      mimeType: PaymentProofMimeType;
      extension: string;
      originalName: string;
      size: number;
    }
  | { ok: false; error: string };

export function isAllowedPaymentProofExtension(filename: string): boolean {
  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  return ["jpg", "jpeg", "png", "webp"].includes(ext);
}

function detectImageMime(buffer: Buffer): PaymentProofMimeType | null {
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return "image/jpeg";
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

export async function validatePaymentProofFile(file: File): Promise<ImageValidation> {
  const originalName = (file.name || "payment-proof").trim();
  if (!file || file.size <= 0) {
    return { ok: false, error: "Select a payment screenshot to upload." };
  }
  if (file.size > PAYMENT_PROOF_MAX_BYTES) {
    return { ok: false, error: "Payment screenshot must be 5 MB or smaller." };
  }
  if (!isAllowedPaymentProofExtension(originalName)) {
    return {
      ok: false,
      error: "Payment screenshot must be a JPG, JPEG, PNG or WEBP image.",
    };
  }
  if (
    file.type &&
    !(PAYMENT_PROOF_MIME_TYPES as readonly string[]).includes(file.type.toLowerCase())
  ) {
    return {
      ok: false,
      error: "Unsupported image format. Use JPG, JPEG, PNG or WEBP.",
    };
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  if (buffer.length === 0 || buffer.length > PAYMENT_PROOF_MAX_BYTES) {
    return { ok: false, error: "Payment screenshot must be 5 MB or smaller." };
  }

  const mimeType = detectImageMime(buffer);
  if (!mimeType) {
    return {
      ok: false,
      error: "The selected file is not a valid JPG, PNG or WEBP image.",
    };
  }

  return {
    ok: true,
    buffer,
    mimeType,
    extension: EXTENSION_BY_MIME[mimeType],
    originalName,
    size: buffer.length,
  };
}

export function buildPaymentProofPath(
  userId: string,
  billId: number,
  extension: string
): string {
  return `${userId}/bill-${billId}/${Date.now()}-${randomUUID()}.${extension}`;
}

export async function uploadPaymentProof(
  admin: SupabaseClient,
  userId: string,
  billId: number,
  file: File
): Promise<{ ok: true; path: string; size: number; mimeType: PaymentProofMimeType } | { ok: false; error: string }> {
  const validated = await validatePaymentProofFile(file);
  if (!validated.ok) return validated;

  const path = buildPaymentProofPath(userId, billId, validated.extension);
  const { error } = await admin.storage
    .from(PAYMENT_PROOF_BUCKET)
    .upload(path, validated.buffer, {
      contentType: validated.mimeType,
      upsert: false,
      cacheControl: "3600",
    });

  if (error) {
    console.error("payment-proof upload error:", error.message);
    const message = /bucket|not found/i.test(error.message)
      ? "Payment screenshot storage is not configured. Please contact the administrator."
      : "Could not upload the payment screenshot. Please try again.";
    return { ok: false, error: message };
  }

  return {
    ok: true,
    path,
    size: validated.size,
    mimeType: validated.mimeType,
  };
}

export async function removePaymentProof(admin: SupabaseClient, path: string): Promise<void> {
  if (!path) return;
  const { error } = await admin.storage.from(PAYMENT_PROOF_BUCKET).remove([path]);
  if (error) {
    console.error("payment-proof cleanup error:", error.message);
  }
}
