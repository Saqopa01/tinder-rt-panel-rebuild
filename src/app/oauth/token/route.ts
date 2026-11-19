import { NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';

function safeEqual(a: string, b: string) {
  const aa = Buffer.from(a.trim());
  const bb = Buffer.from(b.trim());
  return aa.length === bb.length && timingSafeEqual(aa, bb);
}

export async function POST(req: Request) {
  const auth = req.headers.get('authorization') || '';
  const [scheme, encoded] = auth.split(' ');

  let clientId = '';
  let clientSecret = '';

  if (scheme?.toLowerCase() === 'basic' && encoded) {
    try {
      const decoded = Buffer.from(encoded, 'base64').toString();
      const separator = decoded.indexOf(':');

      if (separator !== -1) {
        clientId = decoded.slice(0, separator);
        clientSecret = decoded.slice(separator + 1);
      }
    } catch {}
  }

  if (!clientId || !clientSecret) {
    const form = await req.formData().catch(() => null);
    clientId = String(form?.get('client_id') || '');
    clientSecret = String(form?.get('client_secret') || '');
  }

  const expectedId = process.env.G2A_CLIENT_ID || '';
  const expectedSecret = process.env.G2A_CLIENT_SECRET || '';

  if (!expectedId || !expectedSecret) {
    return NextResponse.json(
      { error: 'server_not_configured' },
      { status: 503 }
    );
  }

  if (
    !safeEqual(clientId, expectedId) ||
    !safeEqual(clientSecret, expectedSecret)
  ) {
    return NextResponse.json(
      { error: 'invalid_client' },
      { status: 401 }
    );
  }

  const token = process.env.G2A_IMPORT_BEARER_TOKEN;

  if (!token || token === 'CONFIGURE_G2A_IMPORT_BEARER_TOKEN') {
    return NextResponse.json(
      { error: 'token_not_configured' },
      { status: 503 }
    );
  }

  return NextResponse.json({
    access_token: token,
    token_type: 'bearer',
    expires_in: 3600
  });
}