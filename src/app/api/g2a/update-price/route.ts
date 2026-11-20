
import { NextRequest, NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { getSupabaseAdmin } from '@/lib/supabase-admin';

export const dynamic = 'force-dynamic';

function authorized(request: NextRequest) {
  const expected = process.env.PANEL_ADMIN_PASSWORD;
  const received = request.headers.get('x-panel-password');

  if (!expected || !received) return false;

  const a = Buffer.from(expected);
  const b = Buffer.from(received);

  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: NextRequest) {
  try {
    if (!authorized(request)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { retailPrice } = await request.json();

    if (
      typeof retailPrice !== 'string' ||
      !/^\d{1,9}(\.\d{1,2})?$/.test(retailPrice) ||
      Number(retailPrice) < 0.01
    ) {
      return NextResponse.json(
        { error: 'Invalid retail price' },
        { status: 400 }
      );
    }

    const db = getSupabaseAdmin();

    const { data: mapping, error } = await db
      .from('marketplace_product_mappings')
      .select('external_offer_id')
      .eq('product_id', 2)
      .eq('external_product_id', '10000505555003')
      .maybeSingle();

    if (error) throw error;

    if (!mapping?.external_offer_id) {
      return NextResponse.json(
        { error: 'G2A offer mapping not found' },
        { status: 404 }
      );
    }

    const clientId = process.env.G2A_API_CLIENT_ID;
    const clientSecret = process.env.G2A_API_CLIENT_SECRET;

    if (!clientId || !clientSecret) {
      return NextResponse.json(
        { error: 'G2A credentials missing' },
        { status: 500 }
      );
    }

    const authResponse = await fetch('https://api.g2a.com/oauth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'client_credentials',
        client_id: clientId,
        client_secret: clientSecret
      }),
      cache: 'no-store'
    });

    const auth = await authResponse.json();

    if (!authResponse.ok || !auth.access_token) {
      return NextResponse.json(
        { error: 'G2A authentication failed' },
        { status: 502 }
      );
    }

    const updateResponse = await fetch(
      `https://api.g2a.com/v3/sales/offers/${mapping.external_offer_id}`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${auth.access_token}`,
          'Content-Type': 'application/json',
          Accept: 'application/json'
        },
        body: JSON.stringify({
          offerType: 'dropshipping',
          variant: {
            price: { retail: retailPrice }
          }
        }),
        cache: 'no-store'
      }
    );

    const responseText = await updateResponse.text();

    if (!updateResponse.ok) {
      return NextResponse.json(
        {
          error: 'G2A price update failed',
          status: updateResponse.status,
          details: responseText
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      success: true,
      retail_price: retailPrice,
      g2a_response: responseText
    });
  } catch (error) {
    console.error('G2A price update error:', error);
    return NextResponse.json(
      { error: 'Price update failed' },
      { status: 500 }
    );
  }
}
