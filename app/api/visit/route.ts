import { counted } from '@/lib/rate-limit';
import { screenOf } from '@/lib/usage';
import { record } from '@/lib/usage-store';

/**
 * POST /api/visit  { path }  counts that a screen was opened (components/VisitCounter.tsx)
 *
 * It answers 204 whether or not anything was counted: a page has no use for the
 * difference. Not counted: screens not in lib/usage.ts, programs that name
 * themselves as robots, browsers asking not to be tracked, and pages of other
 * sites.
 */

const MAX_BODY = 256; // characters
const ROBOT = /bot\b|crawl|spider|slurp|preview|monitor|curl|wget|python/i;
const PHONE = /Mobi|Android|iPhone|iPad/;

const done = () => new Response(null, { status: 204 });

/** A browser says where a request comes from; another site's cannot claim to be here. */
function fromHere(request: Request) {
  const origin = request.headers.get('origin');
  try {
    return !!origin && new URL(origin).host === request.headers.get('host');
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  const { headers } = request;
  const agent = headers.get('user-agent') ?? '';
  const declined = headers.get('sec-gpc') === '1' || headers.get('dnt') === '1';
  const type = headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if (declined || !agent || ROBOT.test(agent) || !fromHere(request)) return done();
  if (type !== 'application/json') return done();
  try {
    const text = await request.text();
    if (text.length > MAX_BODY) return done();
    const screen = screenOf((JSON.parse(text) as { path?: unknown } | null)?.path);
    if (!screen) return done();
    // see proxy.ts: Cloudflare sets this, so without it the request is from home
    const outside = headers.get('cf-connecting-ip');
    await record({
      screen,
      address: outside
        ? counted(outside)
        : (headers.get('x-forwarded-for') ?? '').split(',')[0].trim(),
      agent,
      source: outside ? 'internet' : 'home',
      device: PHONE.test(agent) ? 'phone' : 'computer',
    });
  } catch (err) {
    // a body that is not JSON is the sender's affair; the rest is worth knowing.
    // 3D000 and 42P01: db/app/setup.sh has not been run, so nothing is counted
    const code = (err as { code?: string }).code ?? '';
    if (!(err instanceof SyntaxError) && !['3D000', '42P01'].includes(code)) console.error(err);
  }
  return done();
}
