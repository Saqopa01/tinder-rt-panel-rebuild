import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase-admin';
export async function DELETE(_req:Request,{params}:{params:Promise<{reservation_id:string}>}){try{const {reservation_id}=await params;const db=getSupabaseAdmin();const {data,error}=await db.rpc('release_rt_reservation',{p_reservation_id:reservation_id});if(error)throw error;return NextResponse.json(data)}catch(e){return NextResponse.json({error:e instanceof Error?e.message:'release_failed'},{status:400})}}
