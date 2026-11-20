
import { NextResponse } from 'next/server';
import { createHmac, timingSafeEqual } from 'node:crypto';

function safeEqual(a: string, b: string) {
  const aa = Buffer.from(a);
  const bb = Buffer.from(b);
  return aa.length === bb.length && timingSafeEqual(aa, bb);
}

function createToken(grantType: string, clientId: string, clientSecret: string) {
  if (grantType !== 'client_credentials') {
    return NextResponse.json({ error: 'unsupported_grant_type' }, { status: 400 });
  }

  const credentials = [
    {
      id: process.env.G2A_CLIENT_ID || '',
      secret: process.env.G2A_CLIENT_SECRET || ''
    },
    {
      id: process.env.G2A_SANDBOX_CLIENT_ID || '',
      secret: process.env.G2A_SANDBOX_CLIENT_SECRET || ''
    }
  ];

  const matched = credentials.find(item =>
    item.id &&
    item.secret &&
    safeEqual(clientId, item.id) &&
    safeEqual(clientSecret, item.secret)
  );

  if (!matched) {
    return NextResponse.json({ error: 'invalid_client' }, { status: 401 });
  }

  const expiresAt = Math.floor(Date.now() / 1000) + 3600;
  const payload = Buffer.from(JSON.stringify({ exp: expiresAt })).toString('base64url');

  const signature = createHmac('sha256', matched.secret)
    .update(payload)
    .digest('base64url');

  return NextResponse.json({
    access_token: `${payload}.${signature}`,
    token_type: 'bearer',
    expires_in: 3600
  });
}

export async function POST(req: Request) {
  try {
    const form = await req.formData();

    return createToken(
      String(form.get('grant_type') || ''),
      String(form.get('client_id') || ''),
      String(form.get('client_secret') || '')
    );
  } catch {
    return NextResponse.json({ error: 'invalid_token_request' }, { status: 400 });
  }
}

export async function GET(req: Request) {
  const url = new URL(req.url);

  return createToken(
    url.searchParams.get('grant_type') || '',
    url.searchParams.get('client_id') || '',
    url.searchParams.get('client_secret') || ''
  );
}
