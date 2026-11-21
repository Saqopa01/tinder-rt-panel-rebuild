
import { NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { getSupabaseAdmin } from '@/lib/supabase-admin';
import { verifyG2AToken } from '@/lib/g2a-auth';

export async function POST(req: Request) {
  try {
    const authorization = req.headers.get('authorization') || '';

    if (!authorization.startsWith('Bearer ')) {
      return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
    }

    if (!verifyG2AToken(authorization.slice(7))) {
      return NextResponse.json({ error: 'invalid_token' }, { status: 401 });
    }

    const body = await req.json();

    if (!Array.isArray(body) || body.length < 1 || body.length > 100) {
      return NextResponse.json(
        { error: 'invalid_reservation_items' },
        { status: 400 }
      );
    }

    const items = body.map((item) => ({
      product_id: String(item?.product_id ?? '').trim(),
      quantity: Number(item?.quantity)
    }));

    if (
      items.some(item =>
        !/^\d{14}$/.test(item.product_id) ||
        !Number.isInteger(item.quantity) ||
        item.quantity < 1 ||
        item.quantity > 1000
      )
    ) {
      return NextResponse.json(
        { error: 'invalid_reservation_request' },
        { status: 400 }
      );
    }

    const reservationId = randomUUID();
    const db = getSupabaseAdmin();

    const { data, error } = await db.rpc('reserve_rt_codes_multi', {
      p_marketplace_name: 'G2A',
      p_external_reservation_id: reservationId,
      p_items: items,
      p_ttl_minutes: 30
    });

    if (error) throw error;

    const result = data?.[0];

    if (!result?.reservation_id || !result?.stock) {
      throw new Error('Invalid reservation response');
    }

    return NextResponse.json({
      reservation_id: reservationId,
      stock: result.stock
    });
  } catch (e) {
    console.error('G2A reservation error:', e);

    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'reservation_failed' },
      { status: 400 }
    );
  }
}
