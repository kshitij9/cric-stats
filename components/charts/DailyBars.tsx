'use client';

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AXIS, GRID, TOOLTIP } from '@/components/charts/theme';
import { PLAYER_COLORS } from '@/lib/colors';
import { day, shortDay } from '@/lib/dates';

/** One count for each day. */
export default function DailyBars<T extends { day: string }>({
  data,
  metric,
  label,
}: {
  data: T[];
  metric: keyof T & string;
  label: string;
}) {
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }} barCategoryGap={2}>
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis dataKey="day" {...AXIS} tickFormatter={shortDay} minTickGap={16} />
          <YAxis allowDecimals={false} {...AXIS} />
          <Tooltip
            {...TOOLTIP}
            cursor={{ fill: '#ffffff0d' }}
            labelFormatter={(value) => day(String(value))}
            formatter={(value) => [Number(value).toLocaleString('en-GB'), label]}
          />
          <Bar
            dataKey={metric}
            fill={PLAYER_COLORS[0]}
            radius={[4, 4, 0, 0]}
            maxBarSize={28}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
