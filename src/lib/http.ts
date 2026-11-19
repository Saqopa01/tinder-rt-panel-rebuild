import { NextResponse } from 'next/server';
export function jsonError(message: string, status = 400) { return NextResponse.json({ error: message }, { status }); }
export function bearer(req: Request) { return req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? ''; }
