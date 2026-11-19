import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase-admin';
export async function GET(_req:Request,{params}:{params:Promise<{order_id:string}>}){try{const {order_id}=await params;const db=getSupabaseAdmin();const {data,error}=await db.from('rt_order_items').select('id,product_id,code,created_at').eq('external_order_id',order_id);if(error)throw error;return NextResponse.json({items:data})}catch(e){return NextResponse.json({error:e instanceof Error?e.message:'inventory_lookup_failed'},{status:400})}}
