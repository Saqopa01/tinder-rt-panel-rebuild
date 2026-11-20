
import { createHmac, timingSafeEqual } from 'node:crypto';

export function verifyG2AToken(token: string): boolean {
  try {
    if (!token) return false;

    const parts = token.split('.');
    if (parts.length !== 2) return false;

    const [payload, receivedSignature] = parts;

    const secrets = [
      process.env.G2A_CLIENT_SECRET,
      process.env.G2A_IMPORT_CLIENT_SECRET,
      process.env.G2A_SANDBOX_CLIENT_SECRET
    ].filter((secret): secret is string => Boolean(secret));

    const received = Buffer.from(receivedSignature);

    const validSignature = secrets.some(secret => {
      const expected = createHmac('sha256', secret)
        .update(payload)
        .digest('base64url');

      const expectedBuffer = Buffer.from(expected);

      return received.length === expectedBuffer.length &&
        timingSafeEqual(received, expectedBuffer);
    });

    if (!validSignature) return false;

    const data = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8')
    );

    return typeof data.exp === 'number' &&
      data.exp > Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}
