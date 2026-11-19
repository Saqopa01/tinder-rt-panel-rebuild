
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

    if (!Array.isArray(body) || body.length !== 1) {
      return NextResponse.json(
        { error: 'exactly_one_product_supported' },
        { status: 400 }
      );
    }

    const item = body[0];
    const productId = String(item?.product_id ?? '').trim();
    const quantity = Number(item?.quantity);
    const ttlMinutes = 30;

    if (
      !/^\d{14}$/.test(productId) ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > 1000
    ) {
      return NextResponse.json(
        { error: 'invalid_reservation_request' },
        { status: 400 }
      );
    }

    const reservationId = randomUUID();
    const db = getSupabaseAdmin();

    const { data, error } = await db.rpc('reserve_rt_codes', {
      p_marketplace_name: 'G2A',
      p_external_reservation_id: reservationId,
      p_external_product_id: productId,
      p_quantity: quantity,
      p_ttl_minutes: ttlMinutes
    });

    if (error) throw error;

    const reservedCount = Number(data?.[0]?.inventory_size ?? 0);

    if (reservedCount !== quantity) {
      return NextResponse.json(
        { error: 'insufficient_inventory' },
        { status: 409 }
      );
    }

    return NextResponse.json({
      reservation_id: reservationId,
      stock: [
        {
          product_id: Number(productId),
          inventory_size: reservedCount
        }
      ]
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'reservation_failed' },
      { status: 400 }
    );
  }
}
