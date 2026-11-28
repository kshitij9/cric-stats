import { query } from '@/lib/db';

/**
 * Keeps the answers that are the same for everyone, so that asking again costs
 * the database nothing. An answer is kept for the data it was made from: after a
 * load, which is recorded in data_loads, it is made afresh. Requests for the
 * same thing at the same time share one piece of work.
 *
 * Only for answers that do not depend on who asks.
 */

const NOTICE_WITHIN = 30_000; // ms; how long a new load may go unnoticed
const BROWSER_KEEPS = 60; // seconds
const MOST_ENTRIES = 5_000;
const MOST_CHARS = 20_000_000; // of all that is kept, keys included
const LARGEST = 1_000_000; // of one answer

type Answer = { status: number; type: string; body: string };

const kept = new Map<string, Answer>(); // the one unused longest first
const making = new Map<string, Promise<Answer>>();
let chars = 0;
let latest: { version: Promise<string | null>; at: number } | null = null;

/** Which data is loaded, or null if that cannot be told (nothing is then kept). */
function dataVersion(): Promise<string | null> {
  if (!latest || Date.now() - latest.at > NOTICE_WITHIN) {
    const asked = {
      at: Date.now(),
      version: query<{ version: string }>(
        `SELECT load_id || ' ' || loaded_at AS version
           FROM data_loads ORDER BY load_id DESC LIMIT 1`,
      ).then(
        ([row]) => row?.version ?? null,
        (err) => {
          console.error(err);
          if (latest === asked) latest = null; // ask again next time
          return null;
        },
      ),
    };
    latest = asked;
  }
  return latest.version;
}

const size = (key: string, answer: Answer) => key.length + answer.body.length;

function forget(key: string) {
  const answer = kept.get(key);
  if (!answer) return;
  chars -= size(key, answer);
  kept.delete(key);
}

function keep(key: string, answer: Answer) {
  forget(key);
  if (size(key, answer) > LARGEST) return;
  kept.set(key, answer);
  chars += size(key, answer);
  while (kept.size > MOST_ENTRIES || chars > MOST_CHARS) forget(kept.keys().next().value!);
}

const respond = ({ status, type, body }: Answer, how: 'kept' | 'made') =>
  new Response(body, {
    status,
    headers: {
      'content-type': type,
      'cache-control': status === 200 ? `public, max-age=${BROWSER_KEEPS}` : 'no-store',
      'x-cache': how,
    },
  });

/**
 * Wraps a GET handler. It is given an address holding only the parameters named
 * here, so it cannot depend on anything that does not tell answers apart.
 */
export function publicData<Context>(
  params: string[],
  handler: (request: Request, context: Context) => Promise<Response>,
) {
  return async (request: Request, context: Context): Promise<Response> => {
    const url = new URL(request.url);
    const asked = new URLSearchParams();
    for (const name of params) {
      const value = url.searchParams.get(name);
      if (value !== null) asked.set(name, value);
    }
    url.search = asked.toString();
    const only = new Request(url);

    const version = await dataVersion();
    if (version === null) return handler(only, context);
    const key = `${version} ${url.pathname}${url.search}`;

    const found = kept.get(key);
    if (found) {
      keep(key, found); // now the one used latest
      return respond(found, 'kept');
    }
    let work = making.get(key);
    if (!work) {
      work = handler(only, context)
        .then(async (response) => {
          const answer = {
            status: response.status,
            type: response.headers.get('content-type') ?? 'application/json',
            body: await response.text(),
          };
          // failures and refusals are worked out again each time
          if (answer.status === 200) keep(key, answer);
          return answer;
        })
        .finally(() => making.delete(key));
      making.set(key, work);
    }
    return respond(await work, 'made');
  };
}
