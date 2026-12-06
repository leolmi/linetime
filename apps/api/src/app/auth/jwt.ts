import { createHmac, timingSafeEqual } from 'node:crypto';

export interface JwtPayload {
  sub: string;
  iat: number;
  exp: number;
}

const b64 = (data: Buffer | string) => Buffer.from(data).toString('base64url');
const hmac = (data: string, secret: string) => createHmac('sha256', secret).update(data).digest();

/** Firma un JWT HS256. */
export function signJwt(sub: string, secret: string, days: number, now = Date.now()): string {
  const iat = Math.floor(now / 1000);
  const payload: JwtPayload = { sub, iat, exp: iat + Math.round(days * 86400) };
  const head = `${b64(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))}.${b64(JSON.stringify(payload))}`;
  return `${head}.${b64(hmac(head, secret))}`;
}

/** Verifica firma e scadenza; restituisce il payload o null. */
export function verifyJwt(token: string, secret: string, now = Date.now()): JwtPayload | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [h, p, s] = parts;
  const expected = hmac(`${h}.${p}`, secret);
  const given = Buffer.from(s, 'base64url');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const header = JSON.parse(Buffer.from(h, 'base64url').toString());
    if (header.alg !== 'HS256') return null;
    const payload = JSON.parse(Buffer.from(p, 'base64url').toString()) as JwtPayload;
    if (typeof payload.sub !== 'string' || payload.exp * 1000 <= now) return null;
    return payload;
  } catch {
    return null;
  }
}
