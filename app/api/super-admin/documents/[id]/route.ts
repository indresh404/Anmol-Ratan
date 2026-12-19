import { NextRequest, NextResponse } from 'next/server';
import { requireSuperAdminSession } from '@/lib/super-admin/auth';
import { recordSuperAdminAction } from '@/lib/super-admin/database';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import {
  DOCUMENT_CATEGORIES,
  SOCIETY_DOCUMENT_MIME_TYPE,
  type DocumentCategory,
} from '@/lib/storage/constants';
import { removeSocietyDocument, uploadSocietyDocument } from '@/lib/storage/documents';

interface ExistingDocument {
  document_id: number | string;
  document_name: string;
  description: string;
  category: string;
  storage_path: string;
  original_filename: string;
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  let session;
  try {
    session = await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized. Super Admin access is required.' }, { status: 401 });
  }

  let uploadedPath = '';
  try {
    const { id } = await context.params;
    const documentId = Number(id);
    if (!Number.isInteger(documentId) || documentId <= 0) {
      return NextResponse.json({ error: 'Invalid document ID.' }, { status: 400 });
    }

    const admin = getSupabaseAdminClient();
    const { data: existingData, error: existingErr } = await admin
      .from('society_documents')
      .select('document_id, document_name, description, category, storage_path, original_filename')
      .eq('document_id', documentId)
      .maybeSingle();

    if (existingErr) {
      console.error('Document replace lookup error:', existingErr.message);
      return NextResponse.json({ error: 'Could not load the document.' }, { status: 500 });
    }
    const existing = existingData as ExistingDocument | null;
    if (!existing) {
      return NextResponse.json({ error: 'Document not found.' }, { status: 404 });
    }

    const form = await request.formData();
    const name = String(form.get('name') ?? existing.document_name).trim();
    const description = String(form.get('description') ?? existing.description ?? '').trim();
    const category = String(form.get('category') ?? existing.category).trim() as DocumentCategory;
    const fileEntry = form.get('file');
    const file = fileEntry instanceof File && fileEntry.size > 0 ? fileEntry : null;

    if (name.length < 2 || name.length > 160) {
      return NextResponse.json(
        { error: 'Document name must be between 2 and 160 characters.' },
        { status: 400 }
      );
    }
    if (description.length > 1000) {
      return NextResponse.json({ error: 'Description must be 1000 characters or fewer.' }, { status: 400 });
    }
    if (!DOCUMENT_CATEGORIES.includes(category)) {
      return NextResponse.json({ error: 'Select a valid document category.' }, { status: 400 });
    }

    let nextPath = existing.storage_path;
    let nextOriginal = existing.original_filename;
    let nextSize: number | null = null;

    if (file) {
      const upload = await uploadSocietyDocument(admin, file);
      if (!upload.ok) {
        const status = /not configured/i.test(upload.error)
          ? 503
          : /Could not upload/i.test(upload.error)
            ? 500
            : 400;
        return NextResponse.json({ error: upload.error }, { status });
      }
      uploadedPath = upload.path;
      nextPath = upload.path;
      nextOriginal = upload.originalName;
      nextSize = upload.size;
    }

    const updates: Record<string, unknown> = {
      document_name: name,
      description,
      category,
      storage_path: nextPath,
      original_filename: nextOriginal,
    };
    if (nextSize !== null) {
      updates.file_size_bytes = nextSize;
      updates.mime_type = SOCIETY_DOCUMENT_MIME_TYPE;
    }

    const { data: updated, error: updateErr } = await admin
      .from('society_documents')
      .update(updates)
      .eq('document_id', documentId)
      .select(
        'document_id, document_name, description, category, original_filename, mime_type, file_size_bytes, uploaded_by, uploaded_at, updated_at'
      )
      .single();

    if (updateErr) {
      if (uploadedPath) {
        await removeSocietyDocument(admin, uploadedPath);
        uploadedPath = '';
      }
      console.error('Document update error:', updateErr.message);
      return NextResponse.json({ error: 'Could not update the document.' }, { status: 500 });
    }

    let warning: string | undefined;
    if (uploadedPath && existing.storage_path && existing.storage_path !== uploadedPath) {
      const cleanup = await removeSocietyDocument(admin, existing.storage_path);
      if (!cleanup.ok) {
        warning = 'The document was replaced, but the old file could not be removed from storage.';
      }
    }
    uploadedPath = '';

    await recordSuperAdminAction(
      session,
      file ? 'DOCUMENT_REPLACED' : 'DOCUMENT_UPDATED',
      documentId,
      { documentName: name, category }
    );

    return NextResponse.json({ ok: true, document: updated, ...(warning ? { warning } : {}) });
  } catch (err) {
    if (uploadedPath) {
      try {
        await removeSocietyDocument(getSupabaseAdminClient(), uploadedPath);
      } catch {
        // Best-effort cleanup.
      }
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update document.' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  let session;
  try {
    session = await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized. Super Admin access is required.' }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const documentId = Number(id);
    if (!Number.isInteger(documentId) || documentId <= 0) {
      return NextResponse.json({ error: 'Invalid document ID.' }, { status: 400 });
    }

    const admin = getSupabaseAdminClient();
    const { data: existing, error: lookupErr } = await admin
      .from('society_documents')
      .select('document_id, document_name, storage_path')
      .eq('document_id', documentId)
      .maybeSingle();

    if (lookupErr) {
      console.error('Document delete lookup error:', lookupErr.message);
      return NextResponse.json({ error: 'Could not load the document.' }, { status: 500 });
    }
    if (!existing) {
      return NextResponse.json({ error: 'Document not found.' }, { status: 404 });
    }

    const removed = await removeSocietyDocument(admin, existing.storage_path);
    if (!removed.ok) {
      return NextResponse.json(
        { error: removed.error || 'Could not remove the document file from storage.' },
        { status: 500 }
      );
    }

    const { error: deleteErr } = await admin
      .from('society_documents')
      .delete()
      .eq('document_id', documentId);

    if (deleteErr) {
      console.error('Document delete error:', deleteErr.message);
      return NextResponse.json({ error: 'Could not delete the document record.' }, { status: 500 });
    }

    await recordSuperAdminAction(session, 'DOCUMENT_DELETED', documentId, {
      documentName: existing.document_name,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to delete document.' },
      { status: 500 }
    );
  }
}
