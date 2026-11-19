
import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase-admin';
import { verifyG2AToken } from '@/lib/g2a-auth';

export async function GET(
  req: Request,
  { params }: { params: Promise<{ order_id: string }> }
) {
  const authorization = req.headers.get('authorization') || '';

  if (!authorization.startsWith('Bearer ')) {
    return NextResponse.json(
      { error: 'unauthorized' },
      { status: 401 }
    );
  }

  const token = authorization.slice(7);

  if (!verifyG2AToken(token)) {
    return NextResponse.json(
      { error: 'invalid_token' },
      { status: 401 }
    );
  }

  try {
    const { order_id } = await params;

    if (!order_id) {
      return NextResponse.json(
        { error: 'order_id_required' },
        { status: 400 }
      );
    }

    const db = getSupabaseAdmin();

    const { data, error } = await db
      .from('rt_order_items')
      .select('id,product_id,code,created_at')
      .eq('external_order_id', order_id);

    if (error) throw error;

    return NextResponse.json({ items: data });
  } catch (e) {
    return NextResponse.json(
      {
        error: e instanceof Error
          ? e.message
          : 'inventory_lookup_failed'
      },
      { status: 400 }
    );
  }
}
