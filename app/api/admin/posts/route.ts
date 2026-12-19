import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminSession } from '@/lib/admin/auth';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';

const createPostSchema = z.object({
  post_type: z.enum(['PROBLEM', 'ANNOUNCEMENT']).default('PROBLEM'),
  title: z.string().trim().min(3, 'Title is required.').max(140),
  description: z.string().trim().min(5, 'Description is required.').max(2000),
  category: z.string().trim().max(80).optional().or(z.literal('')),
  related_ref: z.string().trim().max(100).optional().or(z.literal('')),
  scope: z.string().trim().max(80).optional().or(z.literal('')),
});

export async function POST(request: NextRequest) {
  try {
    const session = await getAdminSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const parsed = createPostSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid post details.' },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const postType = data.post_type;
    const now = new Date().toISOString();
    const supabase = getSupabaseAdminClient();

    const { data: post, error } = await supabase
      .from('posts')
      .insert({
        post_type: postType,
        title: data.title,
        description: data.description,
        category: data.category || (postType === 'PROBLEM' ? 'General' : 'Notice'),
        related_ref: data.related_ref || null,
        scope: data.scope || 'All Residents',
        created_by: session.userId,
        status: postType === 'ANNOUNCEMENT' ? 'PUBLISHED' : 'OPEN',
        published_at: postType === 'ANNOUNCEMENT' ? now : null,
      })
      .select('id, post_type, title, status, created_at')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, post });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to create post.' },
      { status: 500 }
    );
  }
}
