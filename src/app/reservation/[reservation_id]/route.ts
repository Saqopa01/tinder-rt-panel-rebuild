import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase-admin';
import { verifyG2AToken } from '@/lib/g2a-auth';

async function authenticate(req: Request) {
  const authorization = req.headers.get('authorization') || '';

  if (!authorization.startsWith('Bearer ')) {
    return false;
  }

  return verifyG2AToken(authorization.slice(7));
}

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ reservation_id: string }> }
) {
  if (!(await authenticate(req))) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  try {
    const { reservation_id } = await params;

    if (!reservation_id || reservation_id.length > 36) {
      return NextResponse.json(
        { error: 'invalid_reservation_id' },
        { status: 400 }
      );
    }

    const db = getSupabaseAdmin();

    const { data, error } = await db.rpc('renew_rt_reservation', {
      p_marketplace_name: 'G2A',
      p_external_reservation_id: reservation_id,
      p_ttl_minutes: 30
    });

    if (error) {
      console.error('G2A reservation renewal error:', error);
      return NextResponse.json(
        { error: 'reservation_renewal_failed' },
        { status: 400 }
      );
    }

    return NextResponse.json(data);
  } catch (error) {
    console.error('G2A reservation PUT error:', error);
    return NextResponse.json(
      { error: 'reservation_renewal_failed' },
      { status: 400 }
    );
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ reservation_id: string }> }
) {
  if (!(await authenticate(req))) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  try {
    const { reservation_id } = await params;

    if (!reservation_id || reservation_id.length > 36) {
      return NextResponse.json(
        { error: 'invalid_reservation_id' },
        { status: 400 }
      );
    }

    const db = getSupabaseAdmin();

    const { data, error } = await db.rpc('release_rt_reservation', {
      p_marketplace_name: 'G2A',
      p_external_reservation_id: reservation_id
    });

    if (error) throw error;

    if (!data || data < 1) {
      return NextResponse.json(
        { error: 'reservation_not_found' },
        { status: 404 }
      );
    }

    return new NextResponse(null, { status: 204 });
  } catch (error) {
    console.error('G2A reservation DELETE error:', error);
    return NextResponse.json(
      { error: 'reservation_release_failed' },
      { status: 400 }
    );
  }
}