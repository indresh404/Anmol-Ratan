export const PAYMENT_PROOF_BUCKET = "payment-proofs";
export const PAYMENT_PROOF_MAX_BYTES = 5 * 1024 * 1024;
export const PAYMENT_PROOF_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;
export type PaymentProofMimeType = (typeof PAYMENT_PROOF_MIME_TYPES)[number];
export const PAYMENT_PROOF_ACCEPT = ".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp";

export const SOCIETY_DOCUMENTS_BUCKET = "society-documents";
export const SOCIETY_DOCUMENT_MAX_BYTES = 20 * 1024 * 1024;
export const SOCIETY_DOCUMENT_MIME_TYPE = "application/pdf";

export const DOCUMENT_CATEGORIES = [
  "Legal",
  "Financial",
  "Meetings",
  "Notices",
  "Rules",
  "Other",
] as const;
export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes < 1024 * 1024) {
    const kb = bytes / 1024;
    return `${kb >= 10 ? Math.round(kb) : kb.toFixed(1)} KB`;
  }
  const mb = bytes / (1024 * 1024);
  return `${mb >= 10 ? mb.toFixed(1) : mb.toFixed(2)} MB`;
}
