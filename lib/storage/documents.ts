import { randomUUID } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  SOCIETY_DOCUMENT_MAX_BYTES,
  SOCIETY_DOCUMENT_MIME_TYPE,
  SOCIETY_DOCUMENTS_BUCKET,
} from "./constants";

export type PdfValidation =
  | {
      ok: true;
      buffer: Buffer;
      originalName: string;
      size: number;
    }
  | { ok: false; error: string };

export async function validatePdfFile(file: File): Promise<PdfValidation> {
  const originalName = (file.name || "document.pdf").trim();
  if (!file || file.size <= 0) {
    return { ok: false, error: "Select a PDF file to upload." };
  }
  if (file.size > SOCIETY_DOCUMENT_MAX_BYTES) {
    return { ok: false, error: "PDF file must be 20 MB or smaller." };
  }
  if (!originalName.toLowerCase().endsWith(".pdf")) {
    return { ok: false, error: "Only PDF files are allowed." };
  }
  if (
    file.type &&
    file.type.toLowerCase() !== SOCIETY_DOCUMENT_MIME_TYPE &&
    file.type.toLowerCase() !== "application/x-pdf"
  ) {
    return { ok: false, error: "Only PDF files are allowed." };
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  if (buffer.length < 5 || buffer.subarray(0, 5).toString("ascii") !== "%PDF-") {
    return { ok: false, error: "The selected file is not a valid PDF document." };
  }
  if (buffer.length > SOCIETY_DOCUMENT_MAX_BYTES) {
    return { ok: false, error: "PDF file must be 20 MB or smaller." };
  }

  return { ok: true, buffer, originalName, size: buffer.length };
}

export function buildDocumentPath(): string {
  const year = new Date().getFullYear();
  return `documents/${year}/${randomUUID()}.pdf`;
}

export async function uploadSocietyDocument(
  admin: SupabaseClient,
  file: File
): Promise<{ ok: true; path: string; size: number; originalName: string } | { ok: false; error: string }> {
  const validated = await validatePdfFile(file);
  if (!validated.ok) return validated;

  const path = buildDocumentPath();
  const { error } = await admin.storage
    .from(SOCIETY_DOCUMENTS_BUCKET)
    .upload(path, validated.buffer, {
      contentType: SOCIETY_DOCUMENT_MIME_TYPE,
      upsert: false,
      cacheControl: "3600",
    });

  if (error) {
    console.error("society-document upload error:", error.message);
    const message = /bucket|not found/i.test(error.message)
      ? "Document storage is not configured. Please contact the administrator."
      : "Could not upload the PDF document. Please try again.";
    return { ok: false, error: message };
  }

  return {
    ok: true,
    path,
    size: validated.size,
    originalName: validated.originalName,
  };
}

export async function removeSocietyDocument(
  admin: SupabaseClient,
  path: string
): Promise<{ ok: boolean; error?: string }> {
  if (!path) return { ok: true };
  const { error } = await admin.storage.from(SOCIETY_DOCUMENTS_BUCKET).remove([path]);
  if (error) {
    console.error("society-document cleanup error:", error.message);
    return { ok: false, error: "Could not remove the document file from storage." };
  }
  return { ok: true };
}
