
import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase-admin';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const { data, error } = await getSupabaseAdmin()
      .from('rt_codes')
      .select('id, product_id, status, created_at')
      .order('id', { ascending: false })
      .limit(500);

    if (error) throw error;

    return NextResponse.json({ codes: data ?? [] });
  } catch (e) {
    console.error('RT_CODE_LIST_ERROR:', e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'codes_unavailable' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();

    const codes = String(body.codes || '')
      .split(/\r?\n/)
      .map(v => v.trim())
      .filter(Boolean);

    const productId = Number(body.product_id);

    if (!codes.length) {
      return NextResponse.json(
        { error: 'no_codes_provided' },
        { status: 400 }
      );
    }

    if (!Number.isInteger(productId) || productId < 1) {
      return NextResponse.json(
        { error: 'invalid_product_id' },
        { status: 400 }
      );
    }

    const db = getSupabaseAdmin();

    // Reject duplicate codes within the submitted batch.
    const uniqueCodes = [...new Set(codes)];

    if (uniqueCodes.length !== codes.length) {
      return NextResponse.json(
        { error: 'duplicate_codes_in_request' },
        { status: 409 }
      );
    }

    // Reject codes that already exist in the database,
    // including previously sold codes.
    const { data: existingCodes, error: duplicateCheckError } = await db
      .from('rt_codes')
      .select('id')
      .in('rt_code', uniqueCodes);

    if (duplicateCheckError) throw duplicateCheckError;

    if (existingCodes && existingCodes.length > 0) {
      return NextResponse.json(
        {
          error: 'codes_already_exist',
          duplicate_count: existingCodes.length
        },
        { status: 409 }
      );
    }

    const rows = codes.map(rt_code => ({
      product_id: productId,
      rt_code,
      status: 'available'
    }));

    const { data, error } = await db
      .from('rt_codes')
      .insert(rows)
      .select('id, product_id, status');

    if (error) throw error;

    // Other products do not require G2A synchronization.
    if (productId !== 2) {
      return NextResponse.json({
        inserted: data?.length ?? 0,
        items: data,
        g2a_sync: 'not_required'
      });
    }

    // Find the connected G2A offer.
    const { data: mapping, error: mappingError } = await db
      .from('marketplace_product_mappings')
      .select('external_offer_id')
      .eq('product_id', productId)
      .eq('external_product_id', '10000505555003')
      .maybeSingle();

    if (mappingError) throw mappingError;

    if (!mapping?.external_offer_id) {
      return NextResponse.json({
        inserted: data?.length ?? 0,
        items: data,
        g2a_sync: 'failed',
        g2a_error: 'G2A offer ID not configured'
      }, { status: 200 });
    }

    // Count the current available stock after insertion.
    const { count, error: stockError } = await db
      .from('rt_codes')
      .select('id', { count: 'exact', head: true })
      .eq('product_id', productId)
      .eq('status', 'available');

    if (stockError) throw stockError;

    const clientId = process.env.G2A_API_CLIENT_ID;
    const clientSecret = process.env.G2A_API_CLIENT_SECRET;

    if (!clientId || !clientSecret) {
      throw new Error('G2A API credentials missing');
    }

    // Authenticate with G2A.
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

    // Update the existing Dropshipping offer stock.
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

    const updateResult = await updateResponse.json().catch(() => null);

    if (!updateResponse.ok) {
      console.error('G2A_STOCK_UPDATE_ERROR:', updateResult);

      return NextResponse.json({
        inserted: data?.length ?? 0,
        items: data,
        available_stock: count ?? 0,
        g2a_sync: 'failed',
        g2a_status: updateResponse.status,
        g2a_error: updateResult
      });
    }

    return NextResponse.json({
      inserted: data?.length ?? 0,
      items: data,
      available_stock: count ?? 0,
      g2a_sync: 'accepted',
      g2a_response: updateResult
    });

  } catch (e) {
    console.error('RT_CODE_IMPORT_ERROR:', e);

    return NextResponse.json(
      {
        error: e instanceof Error ? e.message : 'code_import_failed'
      },
      { status: 500 }
    );
  }
}
