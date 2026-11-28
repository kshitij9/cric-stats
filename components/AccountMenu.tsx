'use client';

import { UserRound } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import SignInButton from '@/components/SignInButton';
import { SECONDARY } from '@/components/ui';
import { useMe } from '@/hooks/useMe';

/** In the header: sign in, or the way to one's account. Nothing where sign-in is off. */
export default function AccountMenu() {
  const { me } = useMe();
  const pathname = usePathname();
  if (!me?.available) return null;
  if (!me.user) return <SignInButton signInAt={me.signInAt!} label="Sign in" quiet />;
  return (
    <Link
      href="/account"
      aria-current={pathname === '/account' ? 'page' : undefined}
      aria-label={`Account of ${me.user.name}`}
      className={`${SECONDARY} max-w-44`}
    >
      <UserRound size={14} className="shrink-0" aria-hidden />
      {/* the icon alone on a phone, where a name would take a row of its own */}
      <span className="hidden truncate sm:inline">{me.user.name}</span>
    </Link>
  );
}
