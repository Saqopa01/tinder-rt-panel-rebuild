
import { NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { getSupabaseAdmin } from '@/lib/supabase-admin';
import { verifyG2AToken } from '@/lib/g2a-auth';

const EUROPE_PRODUCT_ID = '10000505555003';

async function syncEuropeStock(db: ReturnType<typeof getSupabaseAdmin>) {
  try {
    const { count, error: countError } = await db
      .from('rt_codes')
      .select('*', { count: 'exact', head: true })
      .eq('product_id', 2)
      .eq('status', 'available');

    if (countError) throw countError;

    const { data: mapping, error: mappingError } = await db
      .from('marketplace_product_mappings')
      .select('external_offer_id')
      .eq('product_id', 2)
      .eq('external_product_id', EUROPE_PRODUCT_ID)
      .maybeSingle();

    if (mappingError) throw mappingError;
    if (!mapping?.external_offer_id) {
      throw new Error('EUROPE offer mapping not found');
    }

    const clientId = process.env.G2A_API_CLIENT_ID;
    const clientSecret = process.env.G2A_API_CLIENT_SECRET;

    if (!clientId || !clientSecret) {
      throw new Error('G2A credentials missing');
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
      throw new Error('G2A authentication failed');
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
            inventory: {
              size: count ?? 0
            }
          }
        }),
        cache: 'no-store'
      }
    );

    const responseText = await updateResponse.text();

    if (!updateResponse.ok) {
      throw new Error(
        `G2A stock update failed (${updateResponse.status}): ${responseText}`
      );
    }

    return {
      success: true,
      available_stock: count ?? 0
    };
  } catch (error) {
    console.error('EUROPE stock sync error:', error);

    return {
      success: false,
      error: error instanceof Error ? error.message : 'Stock sync failed'
    };
  }
}

export async function POST(req: Request) {
  try {
    const authorization = req.headers.get('authorization') || '';

    if (!authorization.startsWith('Bearer ')) {
      return NextResponse.json(
        { error: 'unauthorized' },
        { status: 401 }
      );
    }

    if (!verifyG2AToken(authorization.slice(7))) {
      return NextResponse.json(
        { error: 'invalid_token' },
        { status: 401 }
      );
    }

    const body = await req.json();

    if (!Array.isArray(body) || body.length < 1 || body.length > 100) {
      return NextResponse.json(
        { error: 'invalid_reservation_items' },
        { status: 400 }
      );
    }

    const items = body.map((item) => ({
      product_id: String(item?.product_id ?? '').trim(),
      quantity: Number(item?.quantity)
    }));

    if (
      items.some(item =>
        !/^\d{14}$/.test(item.product_id) ||
        !Number.isInteger(item.quantity) ||
        item.quantity < 1 ||
        item.quantity > 1000
      )
    ) {
      return NextResponse.json(
        { error: 'invalid_reservation_request' },
        { status: 400 }
      );
    }

    const reservationId = randomUUID();
    const db = getSupabaseAdmin();

    const { data, error } = await db.rpc('reserve_rt_codes_multi', {
      p_marketplace_name: 'G2A',
      p_external_reservation_id: reservationId,
      p_items: items,
      p_ttl_minutes: 30
    });

    if (error) throw error;

    const result = data?.[0];

    if (!result?.reservation_id || !result?.stock) {
      throw new Error('Invalid reservation response');
    }

    // Reservation succeeded. Update the existing EUROPE offer stock.
    const stockSync = await syncEuropeStock(db);

    return NextResponse.json({
      reservation_id: reservationId,
      stock: result.stock,
      stock_sync: stockSync
    });
  } catch (e) {
    console.error('G2A reservation error:', e);

    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'reservation_failed' },
      { status: 400 }
    );
  }
}
