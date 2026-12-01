
"use client";

import { useMemo, useState } from "react";

import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from "recharts";

import { useRaceDataStore } from "../../component/race_data_store";
import { useReplayStore } from "../../component/replay_store";

function getSectorWindows(history) {
  const result = [];

  for (const lap of history || []) {
    const start = Number(lap.lap_start);
    const s1 = Number(lap.sector_1_time);
    const s2 = Number(lap.sector_2_time);
    const s3 = Number(lap.sector_3_time);

    if (
      ![start, s1, s2, s3].every(Number.isFinite) ||
      !(start < s1 && s1 < s2 && s2 < s3)
    ) {
      continue;
    }

    result.push(
      { lap: Number(lap.lap_number), sector: "S1", start, end: s1 },
      { lap: Number(lap.lap_number), sector: "S2", start: s1, end: s2 },
      { lap: Number(lap.lap_number), sector: "S3", start: s2, end: s3 }
    );
  }

  return result;
}

function average(values) {
  return values.length
    ? values.reduce((sum, value) => sum + value, 0) / values.length
    : null;
}

export default function DirtyAirPanel() {
  const data = useRaceDataStore((state) => state.data);

  const startTime = useReplayStore((state) => state.startTime);
  const replayElapsedS = useReplayStore((state) => state.replayElapsedS);

  const currentTimestamp =
    (Number(startTime) || 0) + (Number(replayElapsedS) || 0);

  const [selectedDriver, setSelectedDriver] = useState("");

  const drivers = data?.drivers || [];

  const activeDriver = drivers.some(
    (driver) => driver.driver_code === selectedDriver
  )
    ? selectedDriver
    : drivers[0]?.driver_code || "";

  const result = useMemo(() => {
    const history = data?.timing?.timeline?.[activeDriver] || [];
    const samples = data?.timing?.gap_timeline?.samples || [];

    if (!history.length || !samples.length) {
      return { points: [], currentSector: null };
    }

    const windows = getSectorWindows(history);

    const points = [];
    let currentSector = null;

    for (const window of windows) {
      // Hide future sectors until replay reaches them.
      if (currentTimestamp < window.start) break;

      const sectorEnd = Math.min(window.end, currentTimestamp);

      const gaps = samples
        .filter((sample) => {
          const time = Number(sample.time);

          return (
            Number.isFinite(time) &&
            time >= window.start &&
            time <= sectorEnd &&
            sample.gaps?.[activeDriver] != null &&
            Number.isFinite(Number(sample.gaps[activeDriver]))
          );
        })
        .map((sample) => Number(sample.gaps[activeDriver]));

      if (!gaps.length) continue;

      const point = {
        index: points.length,
        label: `L${window.lap} ${window.sector}`,
        lap: window.lap,
        sector: window.sector,
        gap: average(gaps),
        samples: gaps.length,
        isCurrent:
          currentTimestamp >= window.start &&
          currentTimestamp < window.end,
      };

      points.push(point);

      if (point.isCurrent) {
        currentSector = point.label;
      }
    }

    return { points, currentSector };
  }, [data, activeDriver, currentTimestamp]);

  if (!drivers.length) {
    return (
      <div className="flex h-full items-center justify-center bg-[#080808] font-mono text-xs text-gray-500">
        DRIVER DATA UNAVAILABLE
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-[#080808] text-white">

      <div className="flex shrink-0 items-center gap-3 border-b border-[#252525] px-3 py-3">
        <span className="font-mono text-[10px] text-gray-500">
          DRIVER
        </span>

        <select
          value={activeDriver}
          onChange={(event) => setSelectedDriver(event.target.value)}
          className="rounded-md border border-[#333] bg-[#171717] px-3 py-1.5 font-mono text-xs text-white outline-none focus:border-[#ed0038]"
        >
          {drivers.map((driver) => (
            <option
              key={driver.driver_code}
              value={driver.driver_code}
            >
              {driver.driver_code}
            </option>
          ))}
        </select>

        <span className="ml-auto font-mono text-[9px] text-gray-500">
          {result.currentSector || "REPLAY"}
        </span>
      </div>

      {result.points.length === 0 ? (
        <div className="flex min-h-0 flex-1 items-center justify-center font-mono text-xs text-gray-600">
          WAITING FOR REPLAY SECTOR DATA
        </div>
      ) : (
        <div className="min-h-0 flex-1 px-2 py-3">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={result.points}
              margin={{ top: 12, right: 18, left: 0, bottom: 12 }}
            >
              <CartesianGrid stroke="#252525" strokeDasharray="2 4" />

              <XAxis
                dataKey="label"
                tick={{ fill: "#888", fontSize: 9 }}
                tickLine={false}
                axisLine={{ stroke: "#333" }}
                interval="preserveStartEnd"
              />

              <YAxis
                domain={[0, "auto"]}
                tick={{ fill: "#888", fontSize: 9 }}
                tickLine={false}
                axisLine={false}
                label={{
                  value: "Gap ahead (s)",
                  angle: -90,
                  position: "insideLeft",
                  fill: "#888",
                  fontSize: 10,
                }}
              />

              <Tooltip
                contentStyle={{
                  background: "#171717",
                  border: "1px solid #333",
                  borderRadius: 0,
                  fontSize: 10,
                }}
                formatter={(value) => [
                  `${Number(value).toFixed(3)}s`,
                  "Average estimated gap ahead",
                ]}
              />

              <Bar
                dataKey="gap"
                name="Gap ahead"
                maxBarSize={24}
                isAnimationActive={false}
              >
                {result.points.map((point) => (
                  <Cell
                    key={point.label}
                    fill={point.isCurrent ? "#ed174c" : "#50a9dc"}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      <div className="flex shrink-0 items-center justify-between border-t border-[#252525] px-3 py-2 font-mono text-[9px] text-gray-500">
        <span>DATA: FASTF1 TELEMETRY GAP ESTIMATES</span>
        <span>
          {activeDriver} // {result.points.length} SECTORS REACHED
        </span>
      </div>
    </div>
  );
}
