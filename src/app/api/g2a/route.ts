
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const clientId = process.env.G2A_API_CLIENT_ID;
    const clientSecret = process.env.G2A_API_CLIENT_SECRET;

    if (!clientId || !clientSecret) {
      return NextResponse.json(
        { error: 'G2A API credentials missing' },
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

    const productIds = [
      '10000505555003',
      '10000505555001'
    ];

    const results = [];

    for (const productId of productIds) {
      const url = new URL(
        'https://api.g2a.com/v3/sales/offers'
      );

      url.searchParams.set('productId', productId);

      const response = await fetch(url.toString(), {
        headers: {
          Authorization: `Bearer ${auth.access_token}`,
          Accept: 'application/json'
        },
        cache: 'no-store'
      });

      const result = await response.json();

      results.push({
        product_id: productId,
        http_status: response.status,
        result
      });
    }

    return NextResponse.json({
      success: true,
      results
    });

  } catch (error) {
    console.error('G2A offers error:', error);

    return NextResponse.json(
      { error: 'G2A connection failed' },
      { status: 500 }
    );
  }
}
