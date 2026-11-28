'use client';

import { ChartColumn } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import DailyBars from '@/components/charts/DailyBars';
import FactTable from '@/components/FactTable';
import { Card, Empty, ErrorNote, Loading, PageHeader, Segmented } from '@/components/ui';
import { useJson } from '@/hooks/useJson';
import { useMe } from '@/hooks/useMe';
import { PLAYER_COLORS } from '@/lib/colors';
import { day } from '@/lib/dates';
import {
  PERIODS,
  SCREEN_NAMES,
  type Period,
  type Source,
  type UsageSummary,
} from '@/lib/usage';

const SOURCE_CHOICES: { value: Source; label: string }[] = [
  { value: 'all', label: 'Everywhere' },
  { value: 'internet', label: 'Public address' },
  { value: 'home', label: 'Home network' },
];

type Metric = 'visitors' | 'views';
const METRICS: { value: Metric; label: string }[] = [
  { value: 'visitors', label: 'Visitors' },
  { value: 'views', label: 'Screens opened' },
];

const number = (value: number) => value.toLocaleString('en-GB');

export default function UsagePage() {
  return (
    <>
      <PageHeader icon={ChartColumn} title="Usage">
        How much CricIntell is used. Only totals are kept: nothing here says who anyone is. Days
        run from midnight to midnight UTC.
      </PageHeader>
      <Chosen />
    </>
  );
}

function Chosen() {
  const { me, failed } = useMe();
  if (!me) {
    return failed ? <ErrorNote>Could not check who is signed in.</ErrorNote> : <Loading />;
  }
  if (!me.owner) {
    return (
      <Empty>
        <p>This screen is for the person who runs the app.</p>
        {!me.user && me.available && (
          <Link className="underline hover:text-sky-300" href="/account">
            Sign in
          </Link>
        )}
      </Empty>
    );
  }
  return <Counts />;
}

function Counts() {
  const [days, setDays] = useState<Period>(30);
  const [source, setSource] = useState<Source>('all');
  const [metric, setMetric] = useState<Metric>('visitors');
  const { data, error } = useJson<UsageSummary>(`/api/usage?days=${days}&source=${source}`);

  return (
    <>
      <div className="flex flex-wrap items-end gap-4">
        <Segmented
          label="Period"
          options={PERIODS.map((d) => ({ value: String(d), label: `${d} days` }))}
          value={String(days)}
          onChange={(v) => v && setDays(Number(v) as Period)}
        />
        <Segmented<Source>
          label="Opened from"
          options={SOURCE_CHOICES}
          value={source}
          onChange={(v) => v && setSource(v)}
        />
      </div>
      {error ? (
        <ErrorNote>{error}</ErrorNote>
      ) : data ? (
        <Figures data={data} metric={metric} onMetric={setMetric} />
      ) : (
        <Loading />
      )}
    </>
  );
}

function Figures({
  data,
  metric,
  onMetric,
}: {
  data: UsageSummary;
  metric: Metric;
  onMetric: (metric: Metric) => void;
}) {
  const latest = data.daily.at(-1)!;
  const visitors = data.daily.reduce((sum, d) => sum + d.visitors, 0);
  const views = data.daily.reduce((sum, d) => sum + d.views, 0);
  const most = data.screens[0]?.views ?? 0;
  const { phone, computer } = data.devices;
  const label = METRICS.find((m) => m.value === metric)!.label;

  return (
    <>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile name="Visitors today" value={latest.visitors} />
        <Tile name="Screens opened today" value={latest.views} />
        <Tile
          name={`Visits in ${data.daily.length} days`}
          value={visitors}
          note="One person on one day is one visit"
        />
        <Tile name={`Screens opened in ${data.daily.length} days`} value={views} />
      </dl>

      <Card
        title="Day by day"
        hint={
          data.since
            ? `Counting began on ${day(data.since)}. Earlier days are empty.`
            : 'Nothing has been counted yet.'
        }
        actions={
          <Segmented<Metric>
            label="Figure"
            hideLabel
            options={METRICS}
            value={metric}
            onChange={(v) => v && onMetric(v)}
          />
        }
      >
        <DailyBars data={data.daily} metric={metric} label={label} />
        <details>
          <summary className="cursor-pointer text-sm text-zinc-400 hover:text-sky-300">
            As a table
          </summary>
          <div className="mt-3 max-h-80 overflow-y-auto">
            <FactTable
              first="Day"
              columns={METRICS.map((m) => ({ label: m.label }))}
              rows={[...data.daily].reverse().map((d) => ({
                key: d.day,
                name: day(d.day),
                thin: d.views === 0,
                cells: [number(d.visitors), number(d.views)],
              }))}
            />
          </div>
        </details>
      </Card>

      <Card title="Screens" hint={`How often each was opened in these ${data.daily.length} days.`}>
        {data.screens.length ? (
          <ul className="space-y-3">
            {data.screens.map(({ screen, views }) => (
              <li key={screen} className="space-y-1">
                <div className="flex justify-between gap-3 text-sm">
                  <span>{SCREEN_NAMES[screen] ?? screen}</span>
                  <span className="tabular-nums text-zinc-300">{number(views)}</span>
                </div>
                <div className="h-2" aria-hidden>
                  <div
                    className="h-full rounded-r"
                    style={{ width: `${(views / most) * 100}%`, background: PLAYER_COLORS[0] }}
                  />
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>No screen was opened.</Empty>
        )}
      </Card>

      <Card title="Devices" hint="Visits by kind of device, as the browser describes itself.">
        <dl className="grid grid-cols-2 gap-3">
          <Tile name="Phone or tablet" value={phone} note={share(phone, phone + computer)} />
          <Tile name="Computer" value={computer} note={share(computer, phone + computer)} />
        </dl>
      </Card>

      <Card title="People and teams" hint="As things stand now, whatever is chosen above.">
        <dl className="grid grid-cols-3 gap-3">
          <Tile name="Accounts" value={data.now.accounts} />
          <Tile name="Saved teams" value={data.now.teams} />
          <Tile name="Friendships" value={data.now.friendships} />
        </dl>
      </Card>
    </>
  );
}

const share = (part: number, whole: number) =>
  whole ? `${Math.round((part / whole) * 100)}% of visits` : undefined;

function Tile({ name, value, note }: { name: string; value: number; note?: string }) {
  return (
    <div className="min-w-0 rounded-2xl border border-zinc-800 bg-zinc-900 p-4">
      <dt className="text-xs text-zinc-400">{name}</dt>
      <dd className="mt-1 text-3xl font-semibold">{number(value)}</dd>
      {note && <dd className="mt-1 text-xs text-zinc-500">{note}</dd>}
    </div>
  );
}
