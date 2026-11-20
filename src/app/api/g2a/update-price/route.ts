
import { NextRequest, NextResponse } from 'next/server';
import { verifyG2AToken } from '@/lib/g2a-auth';
import { getSupabaseAdmin } from '@/lib/supabase-admin';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const authorization = request.headers.get('authorization');
    const token = authorization?.startsWith('Bearer ')
      ? authorization.slice(7)
      : '';

    if (!verifyG2AToken(token)) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const body = await request.json();
    const { retailPrice, businessPrice } = body;

    const validPrice = (value: unknown) =>
      typeof value === 'string' &&
      /^\d{1,9}(\.\d{1,2})?$/.test(value) &&
      Number(value) >= 0.01;

    if (!validPrice(retailPrice) || !validPrice(businessPrice)) {
      return NextResponse.json(
        { error: 'Invalid price. Use positive EUR values with up to 2 decimals.' },
        { status: 400 }
      );
    }

    const db = getSupabaseAdmin();

    const { data: mapping, error: mappingError } = await db
      .from('marketplace_product_mappings')
      .select('external_offer_id')
      .eq('product_id', 2)
      .eq('external_product_id', '10000505555003')
      .maybeSingle();

    if (mappingError) throw mappingError;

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
        { error: 'Live G2A API credentials missing' },
        { status: 500 }
      );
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
    price: {
      retail: retailPrice
    }
  }
}),
        cache: 'no-store'
      }
    );

    const responseText = await updateResponse.text();
    let result: unknown = null;

    if (responseText) {
      try {
        result = JSON.parse(responseText);
      } catch {
        result = responseText;
      }
    }

    if (!updateResponse.ok) {
      return NextResponse.json(
        {
          error: 'G2A price update failed',
          status: updateResponse.status,
          details: result
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      success: true,
      external_offer_id: mapping.external_offer_id,
      retail_price: retailPrice,
      business_price: businessPrice,
      g2a_response: result
    });

  } catch (error) {
    console.error('G2A price update error:', error);

    return NextResponse.json(
      { error: 'Price update failed' },
      { status: 500 }
    );
  }
}
