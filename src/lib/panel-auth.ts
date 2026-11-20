import { createHmac, timingSafeEqual } from 'node:crypto';

const COOKIE_NAME = 'panel_session';
const SESSION_DURATION = 8 * 60 * 60;

export function createPanelSession() {
  const secret = process.env.PANEL_ADMIN_PASSWORD;

  if (!secret) {
    throw new Error('PANEL_ADMIN_PASSWORD is missing');
  }

  const payload = Buffer.from(
    JSON.stringify({
      exp: Math.floor(Date.now() / 1000) + SESSION_DURATION
    })
  ).toString('base64url');

  const signature = createHmac('sha256', secret)
    .update(payload)
    .digest('base64url');

  return `${payload}.${signature}`;
}

export function verifyPanelSession(token: string | undefined) {
  try {
    const secret = process.env.PANEL_ADMIN_PASSWORD;

    if (!secret || !token) return false;

    const parts = token.split('.');
    if (parts.length !== 2) return false;

    const [payload, receivedSignature] = parts;

    const expectedSignature = createHmac('sha256', secret)
      .update(payload)
      .digest('base64url');

    const received = Buffer.from(receivedSignature);
    const expected = Buffer.from(expectedSignature);

    if (
      received.length !== expected.length ||
      !timingSafeEqual(received, expected)
    ) {
      return false;
    }

    const data = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8')
    );

    return typeof data.exp === 'number' &&
      data.exp > Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}

export { COOKIE_NAME, SESSION_DURATION };