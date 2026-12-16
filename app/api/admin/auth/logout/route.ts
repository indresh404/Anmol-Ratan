import { NextResponse } from 'next/server';
import { createSupabaseServerAuthClient } from '@/lib/supabase/ssr';

export async function POST() {
  try {
    const supabase = await createSupabaseServerAuthClient();
    await supabase.auth.signOut();
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: true });
  }
}
