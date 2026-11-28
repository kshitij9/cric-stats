import { NextResponse, type NextRequest } from 'next/server';
import { CHANGES, counted, RANKINGS, READS, take, VISITS } from '@/lib/rate-limit';

/**
 * Stands in front of every /api/ address: refuses oversized requests, and an
 * address that asks too often.
 *
 * The address is the one Cloudflare puts in cf-connecting-ip, replacing anything
 * the sender wrote. A request without it did not come through Cloudflare, which
 * means it came from the home network, and is not counted. Anything else put in
 * front of the app must set that header.
 *
 * The counts are held in this module. That holds for one self-hosted server, as
 * here, but not where this file would run apart from the app.
 */

export const config = { matcher: '/api/:path*' };

const LARGEST = 16 * 1024; // bytes; nothing the app sends comes near

const refuse = (status: number, error: string, headers?: Record<string, string>) =>
  NextResponse.json(
    { error },
    { status, headers: { 'cache-control': 'private, no-store', ...headers } },
  );

export function proxy(request: NextRequest) {
  if (Number(request.headers.get('content-length') ?? 0) > LARGEST) {
    return refuse(413, 'that is too much to send');
  }
  const address = request.headers.get('cf-connecting-ip');
  if (!address) return NextResponse.next();
  const reads = request.method === 'GET' || request.method === 'HEAD';
  const who = counted(address);
  const { pathname } = request.nextUrl;
  const ranking = pathname.startsWith('/api/recommend');
  // only the counting itself: anything else asked of that address counts as usual
  const visit = pathname === '/api/visit' && request.method === 'POST';
  const wait =
    visit
      ? take(`visit ${who}`, VISITS)
      : take(`${reads ? 'read' : 'change'} ${who}`, reads ? READS : CHANGES) ||
        (ranking ? take(`ranking ${who}`, RANKINGS) : 0);
  if (!wait) return NextResponse.next();
  return refuse(429, 'too many requests; wait a moment and try again', {
    'retry-after': String(wait),
  });
}
