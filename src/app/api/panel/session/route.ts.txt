import { NextRequest, NextResponse } from 'next/server';
import {
  COOKIE_NAME,
  verifyPanelSession
} from '@/lib/panel-auth';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const token = request.cookies.get(COOKIE_NAME)?.value;
  const valid = verifyPanelSession(token);

  return NextResponse.json({
    authenticated: valid
  });
}