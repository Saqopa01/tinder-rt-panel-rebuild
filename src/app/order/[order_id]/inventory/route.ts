
import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase-admin';
import { verifyG2AToken } from '@/lib/g2a-auth';

export async function GET(
  req: Request,
  { params }: { params: Promise<{ order_id: string }> }
) {
  try {
    const authorization = req.headers.get('authorization') || '';

    if (!authorization.startsWith('Bearer ')) {
      return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
    }

    if (!verifyG2AToken(authorization.slice(7))) {
      return NextResponse.json({ error: 'invalid_token' }, { status: 401 });
    }

    const { order_id } = await params;
    const db = getSupabaseAdmin();

    const { data: order, error: orderError } = await db
      .from('orders')
      .select('id')
      .eq('external_order_id', order_id)
      .maybeSingle();

    if (orderError) throw orderError;

    if (!order) {
      return NextResponse.json({ error: 'order_not_found' }, { status: 404 });
    }

    const { data, error } = await db
      .from('rt_order_items')
      .select('rt_code_id, rt_codes(product_id, rt_code)')
      .eq('order_id', order.id);

    if (error) throw error;

    const grouped = new Map<number, {
      product_id: number;
      inventory_size: number;
      inventory: { id: string; value: string }[];
    }>();

    for (const item of data ?? []) {
      const code = Array.isArray(item.rt_codes)
        ? item.rt_codes[0]
        : item.rt_codes;

      if (!code) continue;

      const productId = Number(code.product_id);

      if (!grouped.has(productId)) {
        grouped.set(productId, {
          product_id: productId,
          inventory_size: 0,
          inventory: []
        });
      }

      const group = grouped.get(productId)!;
      group.inventory.push({
        id: String(item.rt_code_id),
        value: code.rt_code
      });
      group.inventory_size++;
    }

    return NextResponse.json(Array.from(grouped.values()));
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'inventory_lookup_failed' },
      { status: 400 }
    );
  }
}
