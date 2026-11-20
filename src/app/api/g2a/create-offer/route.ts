
import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase-admin';
import { verifyG2AToken } from '@/lib/g2a-auth';

export const dynamic = 'force-dynamic';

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

    if (body.confirm !== 'CREATE_LIVE_OFFER') {
      return NextResponse.json(
        { error: 'explicit_confirmation_required' },
        { status: 400 }
      );
    }

    const clientId = process.env.G2A_API_CLIENT_ID;
    const clientSecret = process.env.G2A_API_CLIENT_SECRET;

    if (!clientId || !clientSecret) {
      throw new Error('G2A API credentials missing');
    }

    const db = getSupabaseAdmin();

    const { count, error: stockError } = await db
      .from('rt_codes')
      .select('id', { count: 'exact', head: true })
      .eq('product_id', 2)
      .eq('status', 'available');

    if (stockError) throw stockError;
    if (!count || count < 1) {
      throw new Error('No available stock');
    }

    const authResponse = await fetch(
      'https://api.g2a.com/oauth/token',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded'
        },
        body: new URLSearchParams({
          grant_type: 'client_credentials',
          client_id: clientId,
          client_secret: clientSecret
        }),
        cache: 'no-store'
      }
    );

    const auth = await authResponse.json();

    if (!authResponse.ok || !auth.access_token) {
      return NextResponse.json(
        { error: 'G2A authentication failed', details: auth },
        { status: 502 }
      );
    }

    const offerResponse = await fetch(
      'https://api.g2a.com/v3/sales/offers',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${auth.access_token}`,
          'Content-Type': 'application/json',
          Accept: 'application/json'
        },
        body: JSON.stringify({
          offerType: 'dropshipping',
          variants: [
            {
              price: {
                retail: '15.00'
              },
              productId: '10000505555003',
              active: true,
              inventory: {
                size: count
              },
              visibility: 'all'
            }
          ]
        }),
        cache: 'no-store'
      }
    );

    const result = await offerResponse.json();

    if (!offerResponse.ok) {
      return NextResponse.json(
        { error: 'G2A offer creation failed', details: result },
        { status: 502 }
      );
    }

    return NextResponse.json({
      success: true,
      stock_submitted: count,
      g2a_response: result
    }, { status: 202 });

  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'offer_creation_failed' },
      { status: 500 }
    );
  }
}
