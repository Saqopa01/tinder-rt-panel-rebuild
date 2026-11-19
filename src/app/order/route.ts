
import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase-admin';
import { verifyG2AToken } from '@/lib/g2a-auth';

export async function POST(req: Request) {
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
    const body = await req.json();

    const reservationId = String(body.reservation_id ?? '');
    const orderId = String(body.order_id ?? '');

    if (!reservationId || !orderId) {
      return NextResponse.json(
        { error: 'invalid_order_request' },
        { status: 400 }
      );
    }

    const db = getSupabaseAdmin();

    const { data, error } = await db.rpc(
      'commit_rt_reservation',
      {
        p_reservation_id: reservationId,
        p_external_order_id: orderId
      }
    );

    if (error) throw error;

    return NextResponse.json(data);
  } catch (e) {
    return NextResponse.json(
      {
        error: e instanceof Error
          ? e.message
          : 'order_commit_failed'
      },
      { status: 400 }
    );
  }
}
