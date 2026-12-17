import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';
import { getAdminSession } from '@/lib/admin/auth';

export async function GET() {
  try {
    const session = await getAdminSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const supabase = getSupabaseAdminClient();
    const { data, error } = await supabase
      .from('expenses')
      .select('id, expense_code, category, vendor, description, amount_paise, expense_date, payment_method, status, created_at')
      .order('expense_date', { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ expenses: data || [] }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load expenses.' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getAdminSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const category = String(body?.category || '').trim();
    const vendor = String(body?.vendor || '').trim();
    const description = String(body?.description || '').trim();
    const amountPaise = Number(body?.amountPaise);
    const paymentMethod = String(body?.paymentMethod || '').trim();
    const expenseDate = String(body?.expenseDate || new Date().toISOString().slice(0, 10));

    if (!category || !vendor || !description || !paymentMethod || !Number.isFinite(amountPaise) || amountPaise <= 0) {
      return NextResponse.json({ error: 'All expense fields are required.' }, { status: 400 });
    }

    const supabase = getSupabaseAdminClient();
    const expenseCode = `EXP-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`;

    const { data, error } = await supabase
      .from('expenses')
      .insert({
        expense_code: expenseCode,
        category,
        vendor,
        description,
        amount_paise: Math.round(amountPaise),
        expense_date: expenseDate,
        payment_method: paymentMethod,
        status: 'APPROVED',
        created_by: session.userId,
      })
      .select('id, expense_code, category, vendor, description, amount_paise, expense_date, payment_method, status')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ expense: data });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to save expense.' },
      { status: 500 }
    );
  }
}
