'use client';

import { ChartColumn, LogOut, Trash2, UserRound } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState, type FormEvent } from 'react';
import SignInButton from '@/components/SignInButton';
import { Card, ErrorNote, Loading, PageHeader, PRIMARY, SECONDARY } from '@/components/ui';
import { useMe } from '@/hooks/useMe';
import { signOut } from '@/lib/account-client';
import { PERSON_NAME_LENGTH, type Account } from '@/lib/accounts';
import { send } from '@/lib/team-client';

export default function AccountPage() {
  return (
    <>
      <PageHeader icon={UserRound} title="Account">
        Signing in is only needed for what is yours. Player records, comparisons and picks are open
        to everyone. See <Link className="underline hover:text-sky-300" href="/privacy">what is
        kept about you</Link>.
      </PageHeader>
      <Suspense fallback={<Loading />}>
        <Chosen />
      </Suspense>
    </>
  );
}

function Chosen() {
  // set when Google, or the server, could not finish signing someone in
  const problem = useSearchParams().has('error');
  const { me, failed, refresh } = useMe();

  if (!me) {
    return failed ? <ErrorNote>Could not check who is signed in.</ErrorNote> : <Loading />;
  }
  if (!me.available) return <ErrorNote>Sign-in is not set up on this server.</ErrorNote>;
  if (!me.user) {
    return (
      <>
        {problem && <ErrorNote>Signing in did not finish. Please try again.</ErrorNote>}
        <Card title="Sign in">
          <p className="text-sm text-zinc-400">
            Your Google account is used to know it is you. There is no password to make.
          </p>
          <SignInButton signInAt={me.signInAt!} />
        </Card>
      </>
    );
  }
  return (
    <>
      <Signed key={me.user.id} user={me.user} refresh={refresh} />
      {me.owner && (
        <Card title="Running the app">
          <p className="text-sm text-zinc-400">
            See how much CricIntell is used. Only you are shown this.
          </p>
          <Link className={SECONDARY} href="/usage">
            <ChartColumn size={14} aria-hidden /> Usage
          </Link>
        </Card>
      )}
    </>
  );
}

function Signed({ user, refresh }: { user: Account; refresh: () => Promise<void> }) {
  const [name, setName] = useState(user.name);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** One change at a time. */
  const change = async (work: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      await work();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const rename = (event: FormEvent) => {
    event.preventDefault();
    change(async () => {
      const changed = await send<Account>('PATCH', '/api/me', { name });
      setName(changed.name);
      await refresh();
      setSaved(true);
    });
  };

  const remove = () =>
    change(async () => {
      await send('DELETE', '/api/me');
      // loaded afresh on purpose, so that nothing of the account stays on screen
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign('/');
    });

  return (
    <>
      {error && <ErrorNote>{error}</ErrorNote>}
      <Card
        title="You"
        actions={
          <button type="button" className={SECONDARY} disabled={busy} onClick={() => change(signOut)}>
            <LogOut size={14} aria-hidden /> Sign out
          </button>
        }
      >
        <form onSubmit={rename} className="max-w-md space-y-1.5">
          <label htmlFor="person-name" className="block text-xs text-zinc-400">
            Your name in the app
          </label>
          <div className="flex gap-2">
            <input
              id="person-name"
              className="min-w-0 flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-sky-500"
              maxLength={PERSON_NAME_LENGTH}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setSaved(false);
              }}
            />
            <button
              type="submit"
              className={PRIMARY}
              disabled={busy || !name.trim() || name === user.name}
            >
              Save
            </button>
          </div>
          <p role="status" className="text-xs text-emerald-300">
            {saved ? 'Name saved' : ''}
          </p>
        </form>
        <p className="break-words text-sm text-zinc-400">
          Signed in as <span className="text-zinc-200">{user.email}</span>. Only you are shown
          this address.
        </p>
      </Card>

      <Card title="Delete account">
        <p className="text-sm text-zinc-400">
          Removes your name, email address, sign-ins, teams and friendships from the app. Copies
          friends made of your teams stay theirs. This cannot be undone.
        </p>
        <div className="flex flex-wrap gap-2">
          {confirming ? (
            <>
              <button
                type="button"
                className={`${SECONDARY} hover:border-red-500 hover:text-red-300`}
                disabled={busy}
                onClick={remove}
              >
                Yes, delete my account
              </button>
              <button type="button" className={SECONDARY} onClick={() => setConfirming(false)}>
                Keep it
              </button>
            </>
          ) : (
            <button type="button" className={SECONDARY} onClick={() => setConfirming(true)}>
              <Trash2 size={14} aria-hidden /> Delete account
            </button>
          )}
        </div>
      </Card>
    </>
  );
}
