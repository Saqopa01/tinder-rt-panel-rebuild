
import { NextResponse } from 'next/server';
import { verifyG2AToken } from '@/lib/g2a-auth';

export async function GET(req: Request) {
  const authorization = req.headers.get('authorization') || '';

  if (!authorization.startsWith('Bearer ')) {
    return NextResponse.json(
      { error: 'unauthorized' },
      { status: 401 }
    );
  }

  if (!verifyG2AToken(authorization.slice(7))) {
    return NextResponse.json(
      { error: 'invalid_token' },
      { status: 401 }
    );
  }

  return new NextResponse(null, { status: 204 });
}
