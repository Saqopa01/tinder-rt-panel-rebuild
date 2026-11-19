import { NextResponse } from 'next/server'; import { getSupabaseAdmin } from '@/lib/supabase-admin';
export async function GET(){try{const {data,error}=await getSupabaseAdmin().from('products').select('*').order('id');if(error)throw error;return NextResponse.json({products:data})}catch(e){return NextResponse.json({error:e instanceof Error?e.message:'products_unavailable'},{status:503})}}
