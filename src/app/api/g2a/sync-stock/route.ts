
import { NextRequest, NextResponse } from 'next/server';
import { verifyG2AToken } from '@/lib/g2a-auth';
import { getSupabaseAdmin } from '@/lib/supabase-admin';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    // 1. Yetkilendirme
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

    // 2. Açık onay kontrolü
    const body = await request.json();

    if (body.confirm !== 'SET_STOCK_ZERO') {
      return NextResponse.json(
        { error: 'Confirmation required' },
        { status: 400 }
      );
    }

    // 3. Supabase bağlantısı
    const db = getSupabaseAdmin();

    // 4. Mevcut G2A teklif eşleştirmesi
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

    // 5. Gerçek kullanılabilir stok miktarı
    const { count, error: stockError } = await db
      .from('rt_codes')
      .select('*', { count: 'exact', head: true })
      .eq('product_id', 2)
      .eq('status', 'available');

    if (stockError) throw stockError;

    const availableStock = count ?? 0;

    // Yalnızca stok gerçekten sıfırsa devam et
    if (availableStock !== 0) {
      return NextResponse.json(
        {
          error: 'Stock is not zero. No G2A update performed.',
          available_stock: availableStock
        },
        { status: 409 }
      );
    }

    // 6. Canlı G2A API bilgileri
    const clientId = process.env.G2A_API_CLIENT_ID;
    const clientSecret = process.env.G2A_API_CLIENT_SECRET;

    if (!clientId || !clientSecret) {
      return NextResponse.json(
        { error: 'Live G2A API credentials missing' },
        { status: 500 }
      );
    }

    // 7. G2A OAuth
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
        {
          error: 'G2A authentication failed',
          details: auth
        },
        { status: 502 }
      );
    }

    // 8. Mevcut teklifin stok miktarını sıfırla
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
              size: 0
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
          error: 'G2A stock update failed',
          status: updateResponse.status,
          details: result
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'G2A offer stock update request accepted.',
      external_offer_id: mapping.external_offer_id,
      available_stock: 0,
      g2a_response: result
    });

  } catch (error) {
    console.error('G2A stock sync error:', error);

    return NextResponse.json(
      { error: 'Stock synchronization failed' },
      { status: 500 }
    );
  }
}
