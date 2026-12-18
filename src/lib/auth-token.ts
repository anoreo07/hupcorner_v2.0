import { getToken, type JWT } from 'next-auth/jwt';
import type { NextRequest } from 'next/server';

/**
 * Reads and verifies the NextAuth JWT from either `__Secure-next-auth.session-token`
 * or `next-auth.session-token`, preventing redirect loops when NEXTAUTH_URL protocol
 * differs from the incoming request (e.g. Vercel HTTPS vs localhost HTTP).
 */
export async function getAuthToken(req: NextRequest): Promise<JWT | null> {
  const secret = process.env.NEXTAUTH_SECRET;
  const protoHeader = req.headers.get('x-forwarded-proto');
  const isHttps =
    protoHeader === 'https' ||
    req.nextUrl.protocol === 'https:' ||
    Boolean(process.env.NEXTAUTH_URL?.startsWith('https://')) ||
    Boolean(process.env.VERCEL);

  const primary = await getToken({ req, secret, secureCookie: isHttps });
  if (primary) return primary;

  return getToken({ req, secret, secureCookie: !isHttps });
}
