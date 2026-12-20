import { NextRequest, NextResponse } from 'next/server';
import { authorizeDocumentAccess } from '@/lib/storage/access';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';

export async function GET(request: NextRequest) {
  try {
    const access = await authorizeDocumentAccess(request);
    if (!access.ok) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const admin = getSupabaseAdminClient();
    const [docsRes, usersRes] = await Promise.all([
      admin
        .from('society_documents')
        .select(
          'document_id, document_name, description, category, original_filename, mime_type, file_size_bytes, uploaded_by, uploaded_at, updated_at'
        )
        .order('uploaded_at', { ascending: false }),
      admin.from('users').select('user_id, name, email'),
    ]);

    if (docsRes.error) {
      console.error('GET /api/documents error:', docsRes.error.message);
      return NextResponse.json(
        { error: 'Could not load society documents. Ensure the latest database schema is applied.' },
        { status: 500 }
      );
    }
    if (usersRes.error) {
      console.error('GET /api/documents users error:', usersRes.error.message);
    }

    const userNames = new Map<string, string>();
    for (const user of usersRes.data ?? []) {
      userNames.set(String(user.user_id), String(user.name || user.email || 'Administrator'));
    }

    const documents = (docsRes.data ?? []).map((doc) => ({
      document_id: Number(doc.document_id),
      document_name: doc.document_name,
      description: doc.description ?? '',
      category: doc.category,
      original_filename: doc.original_filename,
      mime_type: doc.mime_type,
      file_size_bytes: Number(doc.file_size_bytes || 0),
      uploaded_by: doc.uploaded_by,
      uploaded_by_name: userNames.get(String(doc.uploaded_by)) || 'Administrator',
      uploaded_at: doc.uploaded_at,
      updated_at: doc.updated_at,
    }));

    return NextResponse.json(
      { documents },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load society documents.' },
      { status: 500 }
    );
  }
}
