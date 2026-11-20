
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

    const authResponse = await fetch('https://api.g2a.com/oauth/token', {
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
    });

    const auth = await authResponse.json();

    if (!authResponse.ok || !auth.access_token) {
      return NextResponse.json(
        { error: 'G2A authentication failed', details: auth },
        { status: 502 }
      );
    }

    const response = await fetch(
      'https://api.g2a.com/v3/sales/offers?itemsPerPage=100&page=1&type%5B%5D=dropshipping&active=true',
      {
        headers: {
          Authorization: `Bearer ${auth.access_token}`,
          Accept: 'application/json'
        },
        cache: 'no-store'
      }
    );

    const result = await response.json();

    if (!response.ok) {
      return NextResponse.json(
        { error: 'G2A offers request failed', details: result },
        { status: 502 }
      );
    }

    return NextResponse.json(result);
  } catch (error) {
    console.error('G2A offers error:', error);

    return NextResponse.json(
      { error: 'G2A connection failed' },
      { status: 500 }
    );
  }
}
