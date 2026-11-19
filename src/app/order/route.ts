import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase-admin';
export async function POST(req:Request){try{const body=await req.json();const db=getSupabaseAdmin();const {data,error}=await db.rpc('commit_rt_reservation',{p_reservation_id:String(body.reservation_id),p_external_order_id:String(body.order_id??'')});if(error)throw error;return NextResponse.json(data)}catch(e){return NextResponse.json({error:e instanceof Error?e.message:'order_commit_failed'},{status:400})}}
