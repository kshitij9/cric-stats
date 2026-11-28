'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import SignInButton from '@/components/SignInButton';
import { Card, Empty, ErrorNote, Loading, SECONDARY } from '@/components/ui';
import { useMe } from '@/hooks/useMe';

/**
 * Shows its content to someone signed in. A visitor is told how to be, and
 * where to go that needs no account.
 */
export default function SignedInOnly({ children }: { children: ReactNode }) {
  const { me, failed } = useMe();
  if (!me) {
    return failed ? <ErrorNote>Could not check who is signed in.</ErrorNote> : <Loading />;
  }
  if (!me.available) {
    return <Empty>Teams are switched off: sign-in is not set up on this server.</Empty>;
  }
  if (me.user) return children;
  return (
    <Card title="Sign in to make teams">
      <p className="max-w-2xl text-sm leading-relaxed text-zinc-400">
        Your teams are saved to your account, and only you can see them. Without signing in you can
        still match any two franchises&rsquo; latest line-ups, and look up their rivalry.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <SignInButton signInAt={me.signInAt!} />
        <Link href="/matchup" className={SECONDARY}>
          Match two franchises
        </Link>
      </div>
    </Card>
  );
}
