
import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase-admin';
import { verifyG2AToken } from '@/lib/g2a-auth';

export async function POST(req: Request) {
  try {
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

    const body = await req.json();

    const orderId = String(
      body.order_id ?? body.external_order_id ?? ''
    );

    const productId = Number(body.product_id);
    const quantity = Number(body.quantity ?? 1);

    if (
      !orderId ||
      !Number.isInteger(productId) ||
      productId <= 0 ||
      !Number.isInteger(quantity) ||
      quantity <= 0
    ) {
      return NextResponse.json(
        { error: 'invalid_reservation_request' },
        { status: 400 }
      );
    }

    const db = getSupabaseAdmin();

    const { data, error } = await db.rpc('reserve_rt_codes', {
      p_external_order_id: orderId,
      p_product_id: productId,
      p_quantity: quantity,
      p_marketplace: String(body.marketplace ?? 'g2a')
    });

    if (error) throw error;

    return NextResponse.json(data);
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'reservation_failed' },
      { status: 400 }
    );
  }
}
