
import { NextResponse } from 'next/server';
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

    const orderId = String(body.order_id ?? body.external_order_id ?? '').trim();
    const productId = String(body.external_product_id ?? body.product_id ?? '').trim();
    const quantity = Number(body.quantity ?? 1);
    const ttlMinutes = Number(body.ttl_minutes ?? 15);
    const marketplace = String(body.marketplace ?? 'G2A').trim();
    const reservationId = String(
      body.reservation_id ?? `g2a:${orderId}`
    ).trim();

    if (
      !orderId ||
      !productId ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > 1000 ||
      !Number.isInteger(ttlMinutes) ||
      ttlMinutes < 1 ||
      ttlMinutes > 60
    ) {
      return NextResponse.json(
        { error: 'invalid_reservation_request' },
        { status: 400 }
      );
    }

    const db = getSupabaseAdmin();

    const { data, error } = await db.rpc('reserve_rt_codes', {
      p_marketplace_name: marketplace,
      p_external_reservation_id: reservationId,
      p_external_product_id: productId,
      p_quantity: quantity,
      p_ttl_minutes: ttlMinutes
    });

    if (error) throw error;

    return NextResponse.json({
      success: true,
      order_id: orderId,
      reservation: data
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'reservation_failed' },
      { status: 400 }
    );
  }
}
