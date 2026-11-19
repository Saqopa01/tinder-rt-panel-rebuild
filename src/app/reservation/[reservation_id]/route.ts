
import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase-admin';
import { verifyG2AToken } from '@/lib/g2a-auth';

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ reservation_id: string }> }
) {
  const authorization = req.headers.get('authorization') || '';

  if (!authorization.startsWith('Bearer ')) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  if (!verifyG2AToken(authorization.slice(7))) {
    return NextResponse.json({ error: 'invalid_token' }, { status: 401 });
  }

  try {
    const { reservation_id } = await params;

    if (!reservation_id) {
      return NextResponse.json(
        { error: 'reservation_id_required' },
        { status: 400 }
      );
    }

    const db = getSupabaseAdmin();

    const { data, error } = await db.rpc('release_rt_reservation', {
      p_marketplace_name: 'G2A',
      p_external_reservation_id: reservation_id
    });

    if (error) throw error;

    return NextResponse.json({
      success: true,
      released: data
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'release_failed' },
      { status: 400 }
    );
  }
}
