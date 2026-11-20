
import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase-admin';
import { verifyG2AToken } from '@/lib/g2a-auth';

export async function GET(
  req: Request,
  { params }: { params: Promise<{ order_id: string }> }
) {
  try {
    const authorization = req.headers.get('authorization') || '';

    if (!authorization.startsWith('Bearer ')) {
      return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
    }

    if (!verifyG2AToken(authorization.slice(7))) {
      return NextResponse.json({ error: 'invalid_token' }, { status: 401 });
    }

    const { order_id } = await params;

    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(order_id)) {
  return NextResponse.json({ error: 'invalid_order_id' }, { status: 400 });
}

    const db = getSupabaseAdmin();

    const { data: reservation, error: reservationError } = await db
  .from('rt_reservations')
  .select('id')
  .eq('external_reservation_id', order_id)
  .eq('marketplace_id', 1)
  .maybeSingle();

if (reservationError) throw reservationError;

if (!reservation) {
  return NextResponse.json({ error: 'reservation_not_found' }, { status: 404 });
}

const { data: order, error: orderError } = await db
  .from('orders')
  .select('id')
  .eq('reservation_id', reservation.id)
  .eq('marketplace_id', 1)
  .maybeSingle();

if (orderError) throw orderError;

if (!order) {
  return NextResponse.json({ error: 'order_not_found' }, { status: 404 });
}

    const { data: items, error: itemsError } = await db
      .from('rt_order_items')
      .select('rt_code_id, rt_codes(product_id, rt_code)')
      .eq('order_id', order.id);

    if (itemsError) throw itemsError;

    if (!items?.length) {
      return NextResponse.json({ error: 'inventory_not_found' }, { status: 404 });
    }

    const productIds = [
      ...new Set(
        items.map(item => {
          const code = Array.isArray(item.rt_codes)
            ? item.rt_codes[0]
            : item.rt_codes;

          return Number(code?.product_id);
        }).filter(id => Number.isInteger(id) && id > 0)
      )
    ];

    const { data: mappings, error: mappingError } = await db
      .from('marketplace_product_mappings')
      .select('product_id, external_product_id')
      .eq('marketplace_id', 1)
      .in('product_id', productIds);

    if (mappingError) throw mappingError;

    const mappingByProduct = new Map(
      (mappings ?? []).map(mapping => [
        Number(mapping.product_id),
        mapping.external_product_id
      ])
    );

    const grouped = new Map<string, {
      product_id: number;
      inventory_size: number;
      inventory: { id: string; value: string }[];
    }>();

    for (const item of items) {
      const code = Array.isArray(item.rt_codes)
        ? item.rt_codes[0]
        : item.rt_codes;

      if (!code?.rt_code) {
        throw new Error('Order contains an invalid RT code');
      }

      const externalProductId = mappingByProduct.get(Number(code.product_id));

      if (!externalProductId) {
        throw new Error('G2A product mapping not found');
      }

      const productId = String(externalProductId);

      if (!/^\d{14}$/.test(productId)) {
        throw new Error('Invalid G2A external product ID');
      }

      if (!grouped.has(productId)) {
        grouped.set(productId, {
          product_id: Number(productId),
          inventory_size: 0,
          inventory: []
        });
      }

      const group = grouped.get(productId)!;

      group.inventory.push({
        id: String(item.rt_code_id),
        value: String(code.rt_code)
      });

      group.inventory_size++;
    }

    return NextResponse.json(Array.from(grouped.values()));
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'inventory_lookup_failed' },
      { status: 500 }
    );
  }
}
