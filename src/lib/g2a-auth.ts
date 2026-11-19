
import { createHmac, timingSafeEqual } from 'node:crypto';

export function verifyG2AToken(token: string): boolean {
  try {
    const secret = process.env.G2A_IMPORT_CLIENT_SECRET;

    if (!secret || !token) return false;

    const parts = token.split('.');
    if (parts.length !== 2) return false;

    const [payload, receivedSignature] = parts;

    const expectedSignature = createHmac('sha256', secret)
      .update(payload)
      .digest('base64url');

    const a = Buffer.from(receivedSignature);
    const b = Buffer.from(expectedSignature);

    if (a.length !== b.length || !timingSafeEqual(a, b)) {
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
