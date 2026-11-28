'use client';

import { ArrowLeft, Swords } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import FaceOff from '@/components/FaceOff';
import GroundByGround from '@/components/GroundByGround';
import GroundCard from '@/components/GroundCard';
import GroundRecords from '@/components/GroundRecords';
import GroundStars from '@/components/GroundStars';
import HeadToHead from '@/components/HeadToHead';
import IplOnly from '@/components/IplOnly';
import KeyBattles from '@/components/KeyBattles';
import SignInButton from '@/components/SignInButton';
import Stale from '@/components/Stale';
import {
  Card,
  Empty,
  ErrorNote,
  Loading,
  PageHeader,
  SECONDARY,
  Segmented,
} from '@/components/ui';
import VenueSearch from '@/components/VenueSearch';
import { useJson } from '@/hooks/useJson';
import { useKept } from '@/hooks/useKept';
import { useMe } from '@/hooks/useMe';
import { day } from '@/lib/dates';
import type { FaceOff as FaceOffData } from '@/lib/faceoff-types';
import type { CurrentGround, GroundProfile, Matchup, SeasonChoice } from '@/lib/matchup-types';
import { franchiseKey, parseSide } from '@/lib/match-sides';
import { TEAM_SIZE, type Franchise, type TeamListing } from '@/lib/teams';

export default function MatchupPage() {
  return (
    <>
      <PageHeader icon={Swords} title="Matchup">
        Set two sides against each other, your own teams, your friends&rsquo; or the franchises&rsquo;
        latest line-ups: which has batted and bowled better, who has had the better of whom, and how
        a ground plays.
        These are records of past matches. It does not predict a result.
      </PageHeader>
      <div className="flex flex-wrap gap-2">
        <Link href="/teams" className={SECONDARY}>
          <ArrowLeft size={14} aria-hidden /> Teams
        </Link>
        <Link href="/rivalry" className={SECONDARY}>
          Franchise rivalries
        </Link>
      </div>
      <IplOnly>
        {/* the choices are in the address, so a matchup can be bookmarked */}
        <Suspense fallback={<Loading />}>
          <Chosen />
        </Suspense>
      </IplOnly>
    </>
  );
}

type Choice = { a: string; b: string; ground: string; seasons: SeasonChoice };

/** Something that can be put on a side; `version` changes when its players may have. */
type Option = { key: string; label: string; version: string };

function Chosen() {
  const params = useSearchParams();
  const router = useRouter();
  const { me } = useMe();
  const teams = useJson<TeamListing[]>('/api/teams');
  const franchises = useJson<Franchise[]>('/api/franchises');
  const grounds = useJson<CurrentGround[]>('/api/matchup/grounds');

  const choice: Choice = {
    a: params.get('a') ?? '',
    b: params.get('b') ?? '',
    ground: params.get('ground') ?? '',
    seasons: params.get('seasons') === 'all' ? 'all' : 'recent',
  };

  const choose = (change: Partial<Choice>) => {
    const next = { ...choice, ...change };
    const query = new URLSearchParams(
      Object.entries(next).filter(([key, value]) => value && !(key === 'seasons' && value === 'recent')),
    );
    router.replace(`/matchup?${query}`, { scroll: false });
  };

  const saved: (Option & { friends: boolean })[] = (teams.data ?? []).map((t) => ({
    key: String(t.team_id),
    label: t.owner ? `${t.name} (${t.owner.name})` : t.name,
    version: String(t.version),
    friends: Boolean(t.owner),
  }));
  const mine = saved.filter((o) => !o.friends);
  const theirs = saved.filter((o) => o.friends);
  const lineUps: Option[] = (franchises.data ?? []).map((f) => ({
    key: franchiseKey(f.team),
    label: `${f.team} (${day(f.last_match)})`,
    version: f.last_match,
  }));
  // an address may name a team since deleted, or somebody else's
  const find = (key: string) => [...saved, ...lineUps].find((o) => o.key === key);
  const a = find(choice.a);
  const b = choice.b === choice.a ? undefined : find(choice.b);
  const listed = teams.data !== null && franchises.data !== null;
  const unseen =
    listed &&
    [choice.a, choice.b].some((key) => {
      const named = parseSide(key);
      return named !== null && 'team' in named && !find(key);
    });
  const asked = a && b ? new URLSearchParams({ a: a.key, b: b.key }).toString() : '';

  const profile = useJson<GroundProfile>(
    choice.ground
      ? `/api/matchup/ground?venue=${encodeURIComponent(choice.ground)}&seasons=${choice.seasons}`
      : null,
  );
  const venue = profile.data?.venue ?? grounds.data?.find((g) => g.venue_id === choice.ground);
  const groundOk = choice.ground !== '' && !profile.error;
  const matched = useJson<Matchup>(
    a && b && !profile.loading
      ? `/api/matchup?${asked}` +
          (groundOk ? `&venue=${encodeURIComponent(choice.ground)}` : '') +
          // a team changed since must be asked about afresh
          `&v=${a.version}.${b.version}`
      : null,
  );

  const compared = useJson<FaceOffData>(
    a && b && !profile.loading
      ? `/api/matchup/faceoff?${asked}&seasons=${choice.seasons}` +
          (groundOk ? `&venue=${encodeURIComponent(choice.ground)}` : '') +
          `&v=${a.version}.${b.version}`
      : null,
  );

  // what is on screen stays, dimmed, until the answer to a new choice arrives
  const ground = useKept(profile);
  const records = useKept(matched);
  const figures = useKept(compared);

  // the chosen ground is offered with the others even if not used lately
  const switchable =
    venue && !grounds.data?.some((g) => g.venue_id === venue.venue_id)
      ? [...(grounds.data ?? []), venue]
      : (grounds.data ?? []);

  if (franchises.error) return <ErrorNote>{franchises.error}</ErrorNote>;
  if (!franchises.data || (!teams.data && !teams.error)) return <Loading />;

  // said of the sides on screen, once they are the ones chosen
  const chosen = a && b && !records.stale ? (records.data?.sides ?? []) : [];
  const shared =
    chosen.length === 2
      ? chosen[0].players
          .filter((p) => chosen[1].players.some((q) => q.player_id === p.player_id))
          .map((p) => p.unique_name)
      : [];
  const short = chosen
    .map((side) => ({ ...side, size: side.players.length + side.missing }))
    .filter((side) => side.size < TEAM_SIZE);

  return (
    <>
      <Card title="Choose">
        {/* the franchises can still be matched if the saved teams cannot be read */}
        {teams.error && <ErrorNote>{teams.error}</ErrorNote>}
        {unseen && (
          <p className="text-xs text-amber-300">
            This address names a team that is not there for you to see: it may have been deleted, or
            belong to someone else.
            {me?.available && !me.user && ' If it is yours, sign in.'}
          </p>
        )}
        <div className="grid gap-4 md:grid-cols-2">
          <TeamSelect
            label="First team"
            mine={mine}
            theirs={theirs}
            lineUps={lineUps}
            value={a}
            taken={b}
            onChange={(id) => choose({ a: id })}
          />
          <TeamSelect
            label="Second team"
            mine={mine}
            theirs={theirs}
            lineUps={lineUps}
            value={b}
            taken={a}
            onChange={(id) => choose({ b: id })}
          />
        </div>
        {me?.available && !me.user && (
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-xs text-zinc-400">Sign in to put teams of your own on a side.</p>
            <SignInButton signInAt={me.signInAt!} quiet />
          </div>
        )}
        {me?.user && teams.data && mine.length === 0 && (
          <p className="text-xs text-zinc-400">
            <Link className="underline hover:text-sky-300" href="/teams">
              Make a team of your own
            </Link>{' '}
            to put it on a side.
          </p>
        )}
        <div className="max-w-md">
          <VenueSearch
            label="Ground"
            selected={venue ?? null}
            onSelect={(v) => choose({ ground: v?.venue_id ?? '' })}
          />
        </div>
        {grounds.data && (
          <div role="group" aria-label="Grounds of the latest season">
            <p className="mb-1.5 text-xs text-zinc-400">Or a ground of the latest season</p>
            <div className="flex flex-wrap gap-1.5">
              {grounds.data.map((g) => {
                const active = g.venue_id === choice.ground;
                return (
                  <button
                    key={g.venue_id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => choose({ ground: g.venue_id })}
                    className={`rounded-full border px-3 py-1.5 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-sky-400 ${
                      active
                        ? 'border-sky-500 bg-sky-500 font-semibold text-zinc-950'
                        : 'border-zinc-700 text-zinc-300 hover:border-sky-500'
                    }`}
                  >
                    {g.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}
        <div className="space-y-1.5">
          <Segmented<SeasonChoice>
            label="Seasons"
            options={[
              { value: 'recent', label: 'Last 4 seasons' },
              { value: 'all', label: 'All seasons' },
            ]}
            value={choice.seasons}
            onChange={(seasons) => seasons && choose({ seasons })}
          />
          <p className="text-[11px] text-zinc-500">
            For the team comparisons and the ground. Stars, battles, player records and
            head-to-heads cover every season.
          </p>
        </div>
        {shared.length > 0 && (
          <p className="text-xs text-amber-300">
            In both teams: {shared.join(', ')}.
          </p>
        )}
        {short.map((side) => (
          <p key={side.key} className="text-xs text-amber-300">
            {side.name} has only {side.size} of {TEAM_SIZE} players.
          </p>
        ))}
      </Card>

      {a && b && (
        <>
          <Stale when={figures.stale}>
            <FaceOff
              faceOff={figures}
              grounds={switchable}
              ground={groundOk ? choice.ground : ''}
              onGround={(id) => choose({ ground: id })}
            />
          </Stale>
          {records.data && (
            <Stale when={records.stale}>
              <div className="space-y-6">
                {records.data.venue && (
                  <GroundStars sides={records.data.sides} ground={records.data.venue.name} />
                )}
                <KeyBattles
                  sides={records.data.sides}
                  pairs={records.data.pairs}
                  ground={records.data.venue !== null}
                />
              </div>
            </Stale>
          )}
          {figures.data && (
            <Stale when={figures.stale}>
              <GroundByGround data={figures.data} onGround={(id) => choose({ ground: id })} />
            </Stale>
          )}
        </>
      )}

      {choice.ground && (
        <Stale when={ground.stale}>
          <GroundCard profile={ground} />
        </Stale>
      )}

      {!a || !b ? (
        <Empty>Choose two teams to see their players’ records and head-to-heads.</Empty>
      ) : records.error ? (
        <ErrorNote>{records.error}</ErrorNote>
      ) : !records.data ? (
        <Loading />
      ) : (
        <Stale when={records.stale}>
          <div className="space-y-6">
            {records.data.sides.map(
              (side) =>
                side.missing > 0 && (
                  <ErrorNote key={side.key}>
                    {side.missing} of {side.name}’s players are no longer in the match data. Edit the
                    team.
                  </ErrorNote>
                ),
            )}
            {records.data.venue ? (
              <GroundRecords sides={records.data.sides} ground={records.data.venue.name} />
            ) : (
              <Empty>Choose a ground to see what these players have done there.</Empty>
            )}
            <HeadToHead sides={records.data.sides} pairs={records.data.pairs} />
          </div>
        </Stale>
      )}
    </>
  );
}

function TeamSelect({
  label,
  mine,
  theirs,
  lineUps,
  value,
  taken,
  onChange,
}: {
  label: string;
  mine: Option[];
  theirs: Option[];
  lineUps: Option[];
  value: Option | undefined;
  taken: Option | undefined; // chosen on the other side
  onChange: (key: string) => void;
}) {
  const id = label.toLowerCase().replace(/\s+/g, '-');
  const group = (name: string, options: Option[]) =>
    options.length > 0 && (
      <optgroup label={name}>
        {options.map((o) => (
          <option key={o.key} value={o.key} disabled={o.key === taken?.key}>
            {o.label}
          </option>
        ))}
      </optgroup>
    );
  return (
    <div className="min-w-0 space-y-1.5">
      <label htmlFor={id} className="block text-xs text-zinc-400">
        {label}
      </label>
      <select
        id={id}
        className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-sky-500"
        value={value?.key ?? ''}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">Choose a team</option>
        {group('Your teams', mine)}
        {group('Friends’ teams', theirs)}
        {group('Franchises, latest line-up', lineUps)}
      </select>
    </div>
  );
}
