
import { NextRequest, NextResponse } from 'next/server';
import { verifyG2AToken } from '@/lib/g2a-auth';
import { getSupabaseAdmin } from '@/lib/supabase-admin';

export const dynamic = 'force-dynamic';

const PRODUCTS = {
  EUROPE: '10000505555003',
  ROW: '10000505555001'
} as const;

export async function GET(request: NextRequest) {
  try {
    const authorization = request.headers.get('authorization') || '';
    const token = authorization.startsWith('Bearer ')
      ? authorization.slice(7)
      : '';

    if (!verifyG2AToken(token)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const region = request.nextUrl.searchParams.get('region') || 'EUROPE';

    if (region !== 'EUROPE' && region !== 'ROW') {
      return NextResponse.json({ error: 'Invalid region' }, { status: 400 });
    }

    const db = getSupabaseAdmin();

    const { data: mapping, error } = await db
      .from('marketplace_product_mappings')
      .select('external_offer_id')
      .eq('product_id', 2)
      .eq('external_product_id', PRODUCTS[region])
      .maybeSingle();

    if (error) throw error;

    if (!mapping?.external_offer_id) {
      return NextResponse.json({ error: 'Offer mapping not found' }, { status: 404 });
    }

    const clientId = process.env.G2A_API_CLIENT_ID;
    const clientSecret = process.env.G2A_API_CLIENT_SECRET;

    if (!clientId || !clientSecret) {
      return NextResponse.json({ error: 'G2A credentials missing' }, { status: 500 });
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
      return NextResponse.json({ error: 'G2A authentication failed' }, { status: 502 });
    }

    const offerResponse = await fetch(
      `https://api.g2a.com/v3/sales/offers/${mapping.external_offer_id}`,
      {
        headers: {
          Authorization: `Bearer ${auth.access_token}`,
          Accept: 'application/json'
        },
        cache: 'no-store'
      }
    );

    const result = await offerResponse.json();

    if (!offerResponse.ok) {
      return NextResponse.json({
        error: 'G2A offer details request failed',
        status: offerResponse.status,
        details: result
      }, { status: 502 });
    }

    return NextResponse.json({
      success: true,
      region,
      external_product_id: PRODUCTS[region],
      external_offer_id: mapping.external_offer_id,
      offer: result
    });
  } catch (error) {
    console.error('G2A offer details error:', error);
    return NextResponse.json({ error: 'Could not retrieve G2A offer details' }, { status: 500 });
  }
}
