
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

    const reservationId = String(
      body.reservation_id ?? body.external_reservation_id ?? ''
    ).trim();

    const orderId = String(
      body.order_id ?? body.external_order_id ?? ''
    ).trim();

    if (!reservationId || !orderId) {
      return NextResponse.json(
        { error: 'reservation_id_and_order_id_required' },
        { status: 400 }
      );
    }

    const db = getSupabaseAdmin();

    const { data, error } = await db.rpc('commit_rt_reservation', {
      p_marketplace_name: 'G2A',
      p_external_reservation_id: reservationId,
      p_external_order_id: orderId
    });

    if (error) throw error;

    return NextResponse.json({
      success: true,
      order: data
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'order_commit_failed' },
      { status: 400 }
    );
  }
}
