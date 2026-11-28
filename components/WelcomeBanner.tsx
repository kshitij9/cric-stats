'use client';

import { ArrowRight, Scale, Search, Users, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import SignInButton from '@/components/SignInButton';
import { PRIMARY, SECONDARY } from '@/components/ui';
import { useMe } from '@/hooks/useMe';

const STEPS: { icon: LucideIcon; title: string; text: string }[] = [
  {
    icon: Search,
    title: 'Look up a player',
    text: 'Batting and bowling, season by season, and who gets whom out.',
  },
  {
    icon: Scale,
    title: 'Weigh up your options',
    text: 'Put players side by side, or rank them for a ground, an opposition or the death overs.',
  },
  {
    icon: Users,
    title: 'Build your side',
    text: 'Save IPL teams, see how they match up, and compare them with your friends’.',
  },
];

/** The first thing on the home screen: what the app is for and how to start. */
export default function WelcomeBanner() {
  const { me } = useMe();
  // shown only once it is known: nothing is offered where sign-in is switched off
  const visitor = me?.available && !me.user;

  return (
    <section
      aria-labelledby="welcome"
      className="space-y-6 overflow-hidden rounded-3xl border border-sky-500/30 bg-gradient-to-br from-sky-950 via-zinc-900 to-zinc-900 p-5 md:p-8"
    >
      <div className="flex items-center justify-between gap-8">
        <div className="min-w-0 space-y-3">
          <p className="break-words text-sm font-semibold text-sky-300">
            {me?.user ? `Welcome back, ${me.user.name}` : 'Welcome to CricIntell'}
          </p>
          <h1 id="welcome" className="text-3xl font-bold tracking-tight text-balance md:text-4xl">
            Do your homework before you pick your team
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-zinc-300 md:text-base">
            CricIntell turns ball-by-ball records of IPL and international cricket into plain
            answers: how good a player really is, who has the better of whom, and who tends to do
            well in the match you have in mind.
          </p>
          <div className="space-y-3 pt-1">
            <div className="flex flex-wrap gap-2">
              <Link href="/recommend" className={PRIMARY}>
                Find picks for a match <ArrowRight size={16} aria-hidden />
              </Link>
              {visitor && <SignInButton signInAt={me.signInAt!} quiet />}
              {me?.user && (
                <Link href="/teams" className={SECONDARY}>
                  Go to your teams
                </Link>
              )}
            </div>
            <p className="text-xs leading-relaxed text-zinc-400">
              {visitor && 'No account is needed to explore; sign in to save teams and add friends. '}
              Everything shown comes from past matches. Match predictions and fantasy points are not
              built yet.
            </p>
          </div>
        </div>
        <Ground />
      </div>

      <ol aria-label="How it works" className="grid gap-3 md:grid-cols-3">
        {STEPS.map(({ icon: Icon, title, text }, i) => (
          <li
            key={title}
            className="flex gap-3 rounded-2xl border border-zinc-800 bg-zinc-950/60 p-3 md:p-4"
          >
            <Icon size={20} className="mt-0.5 shrink-0 text-sky-400" aria-hidden />
            <div className="space-y-1">
              <h2 className="text-sm font-semibold">
                {i + 1}. {title}
              </h2>
              <p className="text-xs leading-relaxed text-zinc-400">{text}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** A cricket ground from above, as decoration where there is room for it. */
function Ground() {
  return (
    <svg
      viewBox="0 0 200 200"
      className="hidden h-48 w-48 shrink-0 text-sky-400 lg:block"
      fill="none"
      stroke="currentColor"
      aria-hidden
    >
      <circle cx="100" cy="100" r="96" strokeWidth="2" opacity="0.5" />
      <ellipse cx="100" cy="100" rx="58" ry="68" strokeDasharray="4 6" opacity="0.4" />
      <rect x="88" y="55" width="24" height="90" rx="3" fill="currentColor" fillOpacity="0.12" />
      <path d="M82 70h36M82 130h36" opacity="0.7" />
      <path d="M95 62v5M100 62v5M105 62v5M95 133v5M100 133v5M105 133v5" strokeWidth="2" />
      <circle cx="146" cy="58" r="7" fill="currentColor" stroke="none" />
      <path d="M114 88Q142 82 146 66" strokeDasharray="2 5" opacity="0.7" />
    </svg>
  );
}
