import { ShieldCheck } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Card, PageHeader } from '@/components/ui';

export const metadata: Metadata = { title: 'Privacy – CricIntell' };

const SECTIONS = [
  {
    title: 'Without signing in',
    points: [
      'The app keeps no account or record about you.',
      'Your browser remembers your choices, such as the competition and the players compared. They stay on your device.',
      'To stop anyone flooding the app, the server counts requests by network address. The count is held in memory only, and is lost when the app restarts.',
    ],
  },
  {
    title: 'Counting visits',
    points: [
      'The app counts, for each day, how many people visit, how often each screen is opened, whether on a phone or a computer, and whether through the public address or the home network. Only these totals are saved, and only the person who runs the app can see them.',
      'To count a visitor once a day, the server makes a scrambled code from the network address and browser name. It is held in memory only, and thrown away when the day ends or the app restarts. No cookie is used for this.',
      'If your browser asks sites not to track you (Global Privacy Control or Do Not Track), your visits are not counted.',
    ],
  },
  {
    title: 'When you sign in',
    points: [
      'Google tells the app your name, your email address and an ID for your Google account. These are kept. The app asks for nothing else, and cannot read your mail, files or contacts.',
      'Your picture and Google’s access keys are not kept.',
      'A cookie keeps you signed in for up to 30 days after your last visit. Its session is recorded on the server, without your network address or browser.',
      'You can change the name the app shows. Your email address is shown only to you.',
      'The teams you make are saved under your account. Only you can change them.',
    ],
  },
  {
    title: 'Friends',
    points: [
      'You become friends only when one of you sends an invitation link and the other accepts it. Nobody can search for you.',
      'Whoever opens your link and signs in is shown your name before choosing.',
      'Friends see your name, and your teams apart from any set to “Only me”. They can copy a team they can see, and a copy stays theirs even if you later hide or delete yours.',
      'Either of you can end it on the Friends screen. What you could see of each other goes at once.',
      'The app records who is friends with whom, and your invitations: when each was made and who accepted it.',
    ],
  },
  {
    title: 'Where it is kept',
    points: [
      'On a server run by the person who runs this app. Visits reach it through Cloudflare.',
      'Nothing about you is sold or used for advertising, and the app gives its visit counts to no other company.',
      'Backup copies are made each night and removed after 30 days. A copy kept on a second disk is encrypted.',
    ],
  },
];

export default function PrivacyPage() {
  return (
    <>
      <PageHeader icon={ShieldCheck} title="Privacy">
        What CricIntell keeps about you, and how to remove it.
      </PageHeader>
      {SECTIONS.map(({ title, points }) => (
        <Card key={title} title={title}>
          <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-zinc-300">
            {points.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        </Card>
      ))}
      <Card title="Removing it">
        <p className="text-sm leading-relaxed text-zinc-300">
          Delete your account on the{' '}
          <Link className="underline hover:text-sky-300" href="/account">
            Account
          </Link>{' '}
          page. It goes at once, and from the backup copies within 30 days.
        </p>
      </Card>
    </>
  );
}
