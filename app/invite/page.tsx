'use client';

import { UserPlus } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState, useSyncExternalStore } from 'react';
import SignedInOnly from '@/components/SignedInOnly';
import { Card, ErrorNote, Loading, PageHeader, PRIMARY, SECONDARY } from '@/components/ui';
import { INVITE_TOKEN, type Invitation } from '@/lib/friends';
import { send } from '@/lib/team-client';

export default function InvitePage() {
  return (
    <>
      <PageHeader icon={UserPlus} title="Invitation">
        Someone has asked you to be friends on CricIntell. Nothing happens until you accept.
      </PageHeader>
      <Chosen />
    </>
  );
}

// Signing in leaves the page and comes back without the part after "#", so the
// token is held in the tab meanwhile.
const HELD = 'cricintell-invite';

const held = () => {
  try {
    return sessionStorage.getItem(HELD) ?? '';
  } catch {
    return ''; // storage is switched off
  }
};

const hold = (token: string) => {
  try {
    if (token) sessionStorage.setItem(HELD, token);
    else sessionStorage.removeItem(HELD);
  } catch {
    // the link can be opened again after signing in
  }
};

function subscribe(listener: () => void) {
  window.addEventListener('hashchange', listener);
  return () => window.removeEventListener('hashchange', listener);
}

/** The token in the address, or the one held; '' if neither, null until known. */
function useToken() {
  const token = useSyncExternalStore(
    subscribe,
    () => {
      const given = window.location.hash.slice(1);
      const found = given || held();
      return INVITE_TOKEN.test(found) ? found : '';
    },
    () => null,
  );
  useEffect(() => {
    if (token) hold(token);
  }, [token]);
  return token;
}

function Chosen() {
  const token = useToken();
  // kept here, above the answer, so that it stays once the token is let go
  const [accepted, setAccepted] = useState<string | null>(null);

  if (accepted !== null) {
    return (
      <Card title={`You and ${accepted} are friends`}>
        <p className="text-sm text-zinc-400">
          Their teams are on your Teams screen, and can be put on a side in Matchup.
        </p>
        <div className="flex flex-wrap gap-2">
          <Link href="/teams" className={PRIMARY}>
            See teams
          </Link>
          <Link href="/friends" className={SECONDARY}>
            Your friends
          </Link>
        </div>
      </Card>
    );
  }
  if (token === null) return <Loading />;
  if (!token) {
    return <ErrorNote>This invitation link is not complete. Open the link you were sent.</ErrorNote>;
  }
  return (
    <>
      <SignedInOnly
        title="Sign in to see who invited you"
        text="If Google will not sign you in from inside a messenger, open the link in your phone’s own browser."
      >
        <Answer
          key={token}
          token={token}
          onAccepted={(name) => {
            hold('');
            // the token is spent: take it out of the address and the history
            window.history.replaceState(null, '', window.location.pathname);
            setAccepted(name);
          }}
        />
      </SignedInOnly>
    </>
  );
}

function Answer({ token, onAccepted }: { token: string; onAccepted: (from: string) => void }) {
  const [found, setFound] = useState<Invitation | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let wanted = true;
    send<Invitation>('POST', '/api/invites/look', { token }).then(
      (invitation) => wanted && setFound(invitation),
      (err: Error) => wanted && setError(err.message),
    );
    return () => {
      wanted = false;
    };
  }, [token]);

  const accept = async () => {
    setBusy(true);
    setError(null);
    try {
      const { from } = await send<Invitation>('POST', '/api/invites/accept', { token });
      onAccepted(from);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  if (!found) {
    return error ? (
      <>
        <ErrorNote>{error}</ErrorNote>
        <Link href="/teams" className={SECONDARY}>
          Go to your teams
        </Link>
      </>
    ) : (
      <Loading />
    );
  }

  if (found.already_friends) {
    return (
      <Card title={`You and ${found.from} are already friends`}>
        <Link href="/teams" className={SECONDARY}>
          See teams
        </Link>
      </Card>
    );
  }

  return (
    <>
      {error && <ErrorNote>{error}</ErrorNote>}
      <Card title={`${found.from} invites you to be friends`}>
        <p className="max-w-2xl text-sm leading-relaxed text-zinc-400">
          You will see each other&rsquo;s names and teams, apart from teams set to &ldquo;Only
          me&rdquo;, and either of you can copy what the other shares. Email addresses are not shown.
          Either of you can end it at any time.
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={PRIMARY} disabled={busy} onClick={accept}>
            Accept
          </button>
          <Link href="/teams" className={SECONDARY} onClick={() => hold('')}>
            Not now
          </Link>
        </div>
      </Card>
    </>
  );
}
