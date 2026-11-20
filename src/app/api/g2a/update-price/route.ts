
import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getSupabaseAdmin } from '@/lib/supabase-admin';
import { verifyPanelSession, COOKIE_NAME } from '@/lib/panel-auth';

export const dynamic = 'force-dynamic';

const PRODUCTS = {
  EUROPE: '10000505555003',
  ROW: '10000505555001'
} as const;

async function authorized() {
  const cookieStore = await cookies();
  return verifyPanelSession(cookieStore.get(COOKIE_NAME)?.value);
}

export async function POST(request: NextRequest) {
  try {
    if (!(await authorized())) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

        const body = await request.json() as {
      region: 'EUROPE' | 'ROW';
      retailPrice: string;
    };

    const { region, retailPrice } = body;

    if (region !== 'EUROPE' && region !== 'ROW') {
      return NextResponse.json(
        { error: 'Invalid region' },
        { status: 400 }
      );
    }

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
      .eq('external_product_id', PRODUCTS[region])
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
          offerType: region === 'ROW' ? 'game' : 'dropshipping',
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

    if (!updateResponse.ok) {
      return NextResponse.json(
        {
          error: 'G2A price update failed',
          region,
          status: updateResponse.status,
          details: responseText
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      success: true,
      region,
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
