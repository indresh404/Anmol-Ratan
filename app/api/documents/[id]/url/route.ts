import { NextRequest, NextResponse } from 'next/server';
import { authorizeDocumentAccess } from '@/lib/storage/access';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { SOCIETY_DOCUMENTS_BUCKET } from '@/lib/storage/constants';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const access = await authorizeDocumentAccess(request);
    if (!access.ok) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const { id } = await context.params;
    const documentId = Number(id);
    if (!Number.isInteger(documentId) || documentId <= 0) {
      return NextResponse.json({ error: 'Invalid document ID.' }, { status: 400 });
    }

    const admin = getSupabaseAdminClient();
    const { data: doc, error } = await admin
      .from('society_documents')
      .select('document_id, document_name, storage_path, original_filename')
      .eq('document_id', documentId)
      .maybeSingle();

    if (error) {
      console.error('GET /api/documents/[id]/url lookup error:', error.message);
      return NextResponse.json({ error: 'Could not load the document.' }, { status: 500 });
    }
    if (!doc) {
      return NextResponse.json({ error: 'Document not found.' }, { status: 404 });
    }
    if (!doc.storage_path) {
      return NextResponse.json({ error: 'Document file path is missing.' }, { status: 404 });
    }

    const mode = request.nextUrl.searchParams.get('mode') === 'download' ? 'download' : 'preview';
    const expiresIn = 300;
    const { data, error: signErr } = await admin.storage
      .from(SOCIETY_DOCUMENTS_BUCKET)
      .createSignedUrl(
        doc.storage_path,
        expiresIn,
        mode === 'download' ? { download: doc.original_filename || `${doc.document_name}.pdf` } : undefined
      );

    if (signErr || !data?.signedUrl) {
      if (signErr) console.error('Document signed URL error:', signErr.message);
      return NextResponse.json(
        { error: 'The PDF file is unavailable or missing from storage.' },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { url: data.signedUrl, expiresIn, mode },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to open document.' },
      { status: 500 }
    );
  }
}
