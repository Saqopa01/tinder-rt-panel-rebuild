
import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase-admin';
import { verifyG2AToken } from '@/lib/g2a-auth';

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

    const reservationId = String(body.reservation_id ?? '').trim();
    const orderId = String(body.g2a_order_id ?? '').trim();

    if (!reservationId || !/^\d{14,19}$/.test(orderId)) {
      return NextResponse.json({ error: 'invalid_order_request' }, { status: 400 });
    }

    const db = getSupabaseAdmin();

    const { data: committed, error: commitError } = await db.rpc(
      'commit_rt_reservation',
      {
        p_marketplace_name: 'G2A',
        p_external_reservation_id: reservationId,
        p_external_order_id: orderId
      }
    );

    if (commitError) throw commitError;

    const result = committed?.[0];

    if (!result?.order_id) {
      throw new Error('Order commit returned no order ID');
    }

    const { data: items, error: itemsError } = await db
      .from('rt_order_items')
      .select('rt_code_id, rt_codes(product_id, rt_code)')
      .eq('order_id', result.order_id);

    if (itemsError) throw itemsError;

    const productIds = [...new Set(
      (items ?? []).map(item => {
        const code = Array.isArray(item.rt_codes)
          ? item.rt_codes[0]
          : item.rt_codes;
        return Number(code?.product_id);
      }).filter(Boolean)
    )];

    const { data: mappings, error: mappingError } = await db
      .from('marketplace_product_mappings')
      .select('product_id, external_product_id')
      .eq('marketplace_id', 1)
      .in('product_id', productIds);

    if (mappingError) throw mappingError;

    const stock = (mappings ?? []).map(mapping => {
      const inventory = (items ?? []).flatMap(item => {
        const code = Array.isArray(item.rt_codes)
          ? item.rt_codes[0]
          : item.rt_codes;

        if (Number(code?.product_id) !== Number(mapping.product_id)) {
          return [];
        }

        return [{
          id: String(item.rt_code_id),
          value: String(code.rt_code)
        }];
      });

      return {
        product_id: Number(mapping.external_product_id),
        inventory_size: inventory.length,
        inventory
      };
    });

    if (stock.some(item => item.inventory_size === 0)) {
      throw new Error('Committed order inventory mapping is incomplete');
    }

    return NextResponse.json({
      order_id: reservationId,
      stock
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'order_commit_failed' },
      { status: 400 }
    );
  }
}
