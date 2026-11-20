
import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase-admin';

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
      return NextResponse.json({ error: 'no_codes_provided' }, { status: 400 });
    }

    if (!Number.isInteger(productId) || productId < 1) {
      return NextResponse.json({ error: 'invalid_product_id' }, { status: 400 });
    }

    const rows = codes.map(rt_code => ({
      product_id: productId,
      rt_code,
      status: 'available'
    }));

    const { data, error } = await getSupabaseAdmin()
      .from('rt_codes')
      .insert(rows)
      .select('id, product_id, status');

    if (error) throw error;

    return NextResponse.json({
      inserted: data?.length ?? 0,
      items: data
    });
  } catch (e) {
    console.error('RT_CODE_IMPORT_ERROR:', e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'code_import_failed' },
      { status: 500 }
    );
  }
}
