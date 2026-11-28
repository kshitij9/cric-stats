'use client';

import { ArrowLeft, Copy, Link2, Share2, UserMinus, UsersRound, X } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import SignedInOnly from '@/components/SignedInOnly';
import { Card, Empty, ErrorNote, Loading, PageHeader, PRIMARY, SECONDARY } from '@/components/ui';
import { useJson } from '@/hooks/useJson';
import { useMe } from '@/hooks/useMe';
import { day } from '@/lib/dates';
import {
  INVITE_DAYS,
  invitePath,
  type Friend,
  type Invite,
  type NewInvite,
} from '@/lib/friends';
import { send } from '@/lib/team-client';

export default function FriendsPage() {
  return (
    <>
      <PageHeader icon={UsersRound} title="Friends">
        Friends see each other&rsquo;s teams, can copy them and can match them up. A team set to
        &ldquo;Only me&rdquo; stays yours alone. Nobody is shown your email address.
      </PageHeader>
      <Link href="/teams" className={SECONDARY}>
        <ArrowLeft size={14} aria-hidden /> Teams
      </Link>
      <SignedInOnly
        title="Sign in to add friends"
        text="Friends are tied to your account. To accept an invitation, open the link you were sent."
      >
        <Friends />
      </SignedInOnly>
    </>
  );
}

const date = (iso: string) => day(iso.slice(0, 10));

function Friends() {
  const { me } = useMe();
  // asked again, under a new address, after every change
  const [changes, setChanges] = useState(0);
  const friends = useJson<Friend[]>(`/api/friends?after=${changes}`);
  const invites = useJson<Invite[]>(`/api/invites?after=${changes}`);
  // keep the last lists on screen while the next ones are on their way
  const [kept, setKept] = useState<{ friends: Friend[] | null; invites: Invite[] | null }>({
    friends: null,
    invites: null,
  });
  if (
    (friends.data && friends.data !== kept.friends) ||
    (invites.data && invites.data !== kept.invites)
  ) {
    setKept({ friends: friends.data ?? kept.friends, invites: invites.data ?? kept.invites });
  }
  const list = friends.data ?? kept.friends;
  const waiting = invites.data ?? kept.invites;

  const [made, setMade] = useState<NewInvite | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** One change at a time; the lists are read again whether or not it worked. */
  const change = async (work: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
      setChanges((n) => n + 1);
    }
  };

  const problem = friends.error ?? invites.error;
  if (problem) return <ErrorNote>{problem}</ErrorNote>;
  if (!list || !waiting) return <Loading />;

  return (
    <>
      {error && <ErrorNote>{error}</ErrorNote>}
      <Card
        title="Invite a friend"
        hint={`Send the link by any messenger. It works once, for ${INVITE_DAYS} days, for whoever opens it first and accepts.`}
      >
        <button
          type="button"
          className={PRIMARY}
          disabled={busy}
          onClick={() =>
            change(async () => setMade(await send<NewInvite>('POST', '/api/invites')))
          }
        >
          <Link2 size={14} aria-hidden /> Make an invitation link
        </button>
        {made && (
          <InviteLink key={made.invite_id} link={`${me!.signInAt}${invitePath(made.token)}`} />
        )}
        {waiting.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-sm font-semibold">Waiting to be accepted</h3>
            <ul aria-label="Invitations waiting" className="space-y-2">
              {waiting.map((invite) => (
                <li
                  key={invite.invite_id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-2"
                >
                  <span className="text-xs text-zinc-400">
                    Made {date(invite.created_at)}, works until {date(invite.expires_at)}
                  </span>
                  <button
                    type="button"
                    className={SECONDARY}
                    disabled={busy}
                    onClick={() =>
                      change(async () => {
                        await send('DELETE', `/api/invites/${invite.invite_id}`);
                        if (made?.invite_id === invite.invite_id) setMade(null);
                      })
                    }
                  >
                    <X size={14} aria-hidden /> Cancel
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>

      <Card title="Your friends">
        {list.length === 0 ? (
          <Empty>No friends yet. Send someone an invitation link.</Empty>
        ) : (
          <ul aria-label="Your friends" className="grid gap-3 md:grid-cols-2">
            {list.map((friend) => (
              <FriendCard
                key={friend.id}
                friend={friend}
                busy={busy}
                onRemove={() =>
                  change(() => send('DELETE', `/api/friends/${encodeURIComponent(friend.id)}`))
                }
              />
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}

function InviteLink({ link }: { link: string }) {
  const [said, setSaid] = useState('');
  // phones offer their own list of apps to send with
  const canShare = typeof navigator.share === 'function';

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setSaid('Link copied');
    } catch {
      setSaid('Select the link and copy it');
    }
  };

  const share = () =>
    // closing the list without choosing is not a failure worth reporting
    navigator.share({ title: 'CricIntell invitation', url: link }).catch(() => {});

  return (
    <div className="space-y-2">
      <label htmlFor="invite-link" className="block text-xs text-zinc-400">
        Your invitation link. Copy it now: it cannot be shown again.
      </label>
      <div className="flex flex-wrap gap-2">
        <input
          id="invite-link"
          readOnly
          value={link}
          onFocus={(e) => e.target.select()}
          className="min-w-0 flex-1 basis-60 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-sky-500"
        />
        <button type="button" className={SECONDARY} onClick={copy}>
          <Copy size={14} aria-hidden /> Copy link
        </button>
        {canShare && (
          <button type="button" className={SECONDARY} onClick={share}>
            <Share2 size={14} aria-hidden /> Share
          </button>
        )}
      </div>
      <p role="status" className="text-xs text-emerald-300">
        {said}
      </p>
    </div>
  );
}

function FriendCard({
  friend,
  busy,
  onRemove,
}: {
  friend: Friend;
  busy: boolean;
  onRemove: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  return (
    <li className="flex flex-col gap-3 rounded-xl border border-zinc-800 bg-zinc-950 p-4">
      <div>
        <h3 className="break-words font-semibold">{friend.name}</h3>
        <p className="text-xs text-zinc-500">Friends since {date(friend.since)}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {confirming ? (
          <>
            <span className="w-full text-xs text-zinc-300">
              Remove {friend.name}? You will no longer see each other&rsquo;s teams. Copies already
              made stay.
            </span>
            <button
              type="button"
              className={`${SECONDARY} hover:border-red-500 hover:text-red-300`}
              disabled={busy}
              onClick={onRemove}
            >
              Yes, remove
            </button>
            <button type="button" className={SECONDARY} onClick={() => setConfirming(false)}>
              Stay friends
            </button>
          </>
        ) : (
          <button type="button" className={SECONDARY} onClick={() => setConfirming(true)}>
            <UserMinus size={14} aria-hidden /> Remove
          </button>
        )}
      </div>
    </li>
  );
}
