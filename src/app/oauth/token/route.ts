
import { NextResponse } from 'next/server';
import { createHmac, timingSafeEqual } from 'node:crypto';

function safeEqual(a: string, b: string) {
  const aa = Buffer.from(a);
  const bb = Buffer.from(b);
  return aa.length === bb.length && timingSafeEqual(aa, bb);
}

export async function POST(req: Request) {
  try {
    const form = await req.formData();

    const auth = req.headers.get('authorization') || '';
    const basicMatch = auth.match(/^Basic\s+(.+)$/i);

    let clientId = '';
    let clientSecret = '';

    if (basicMatch) {
      const decoded = Buffer.from(basicMatch[1], 'base64').toString();
      const separator = decoded.indexOf(':');

      if (separator !== -1) {
        clientId = decoded.slice(0, separator);
        clientSecret = decoded.slice(separator + 1);
      }
    }

    if (!clientId || !clientSecret) {
      clientId = String(form.get('client_id') || '');
      clientSecret = String(form.get('client_secret') || '');
    }

    if (form.get('grant_type') !== 'client_credentials') {
      return NextResponse.json(
        { error: 'unsupported_grant_type' },
        { status: 400 }
      );
    }

    const expectedId = process.env.G2A_IMPORT_CLIENT_ID || '';
    const expectedSecret = process.env.G2A_IMPORT_CLIENT_SECRET || '';

    if (
      !expectedId ||
      !expectedSecret ||
      !safeEqual(clientId, expectedId) ||
      !safeEqual(clientSecret, expectedSecret)
    ) {
      return NextResponse.json(
        { error: 'invalid_client' },
        { status: 401 }
      );
    }

    const expiresAt = Math.floor(Date.now() / 1000) + 3600;

    const payload = Buffer.from(
      JSON.stringify({ exp: expiresAt })
    ).toString('base64url');

    const signature = createHmac('sha256', expectedSecret)
      .update(payload)
      .digest('base64url');

    return NextResponse.json({
      access_token: `${payload}.${signature}`,
      token_type: 'bearer',
      expires_in: 3600
    });
  } catch {
    return NextResponse.json(
      { error: 'invalid_token_request' },
      { status: 400 }
    );
  }
}
