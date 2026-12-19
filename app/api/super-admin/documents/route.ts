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

export async function POST(request: NextRequest) {
  let session;
  try {
    session = await requireSuperAdminSession();
  } catch {
    return NextResponse.json({ error: 'Unauthorized. Super Admin access is required.' }, { status: 401 });
  }

  let uploadedPath = '';
  try {
    const form = await request.formData();
    const name = String(form.get('name') || '').trim();
    const description = String(form.get('description') || '').trim();
    const category = String(form.get('category') || '').trim() as DocumentCategory;
    const fileEntry = form.get('file');
    const file = fileEntry instanceof File ? fileEntry : null;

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
    if (!file || file.size <= 0) {
      return NextResponse.json({ error: 'Select a PDF file to upload.' }, { status: 400 });
    }

    const admin = getSupabaseAdminClient();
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

    const { data: inserted, error: insertErr } = await admin
      .from('society_documents')
      .insert({
        document_name: name,
        description,
        category,
        storage_path: upload.path,
        original_filename: upload.originalName,
        mime_type: SOCIETY_DOCUMENT_MIME_TYPE,
        file_size_bytes: upload.size,
        uploaded_by: session.userId,
      })
      .select(
        'document_id, document_name, description, category, original_filename, mime_type, file_size_bytes, uploaded_by, uploaded_at, updated_at'
      )
      .single();

    if (insertErr) {
      await removeSocietyDocument(admin, uploadedPath);
      uploadedPath = '';
      console.error('Document insert error:', insertErr.message);
      return NextResponse.json(
        { error: 'Could not save document details. Ensure the latest database schema is applied.' },
        { status: 500 }
      );
    }

    await recordSuperAdminAction(session, 'DOCUMENT_UPLOADED', inserted.document_id, {
      documentName: name,
      category,
    });

    return NextResponse.json({ ok: true, document: inserted }, { status: 201 });
  } catch (err) {
    if (uploadedPath) {
      try {
        await removeSocietyDocument(getSupabaseAdminClient(), uploadedPath);
      } catch {
        // Best-effort cleanup; the original error is returned below.
      }
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to upload document.' },
      { status: 500 }
    );
  }
}
