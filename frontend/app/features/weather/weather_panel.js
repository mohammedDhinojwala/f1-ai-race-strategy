
"use client";

import { useMemo } from "react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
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

export default function WeatherPanel() {
  const data = useRaceDataStore((state) => state.data);

  const startTime = useReplayStore((state) => state.startTime);
  const replayElapsedS = useReplayStore((state) => state.replayElapsedS);

  const currentTimestamp =
    (Number(startTime) || 0) + (Number(replayElapsedS) || 0);

  const result = useMemo(() => {
    const timelines = data?.timing?.timeline || {};
    const weatherRecords = data?.weather?.records || [];

    const leaderCode = Object.keys(timelines).find(
      (code) => timelines[code]?.length
    );

    if (!leaderCode || !weatherRecords.length) {
      return { points: [], currentSector: null };
    }

    const windows = getSectorWindows(timelines[leaderCode]);

    const points = [];
    let currentSector = null;

    for (const window of windows) {
      // Future sectors must not appear before replay reaches them.
      if (currentTimestamp < window.start) break;

      const sectorEnd = Math.min(window.end, currentTimestamp);

      const samples = weatherRecords.filter((record) => {
        const time = Number(record.session_time);
        return (
          Number.isFinite(time) &&
          time >= window.start &&
          time <= sectorEnd
        );
      });

      if (!samples.length) continue;

      const airValues = samples
        .map((record) => Number(record.air_temperature))
        .filter(Number.isFinite);

      const trackValues = samples
        .map((record) => Number(record.track_temperature))
        .filter(Number.isFinite);

      if (!airValues.length && !trackValues.length) continue;

      const point = {
        index: points.length,
        label: `L${window.lap} ${window.sector}`,
        lap: window.lap,
        sector: window.sector,
        air: average(airValues),
        track: average(trackValues),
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
  }, [data, currentTimestamp]);

  if (!data?.weather?.records?.length) {
    return (
      <div className="flex h-full items-center justify-center bg-[#080808] font-mono text-xs text-gray-500">
        WEATHER DATA UNAVAILABLE
      </div>
    );
  }

  if (!result.points.length) {
    return (
      <div className="flex h-full items-center justify-center bg-[#080808] font-mono text-xs text-gray-500">
        WAITING FOR REPLAY TO REACH THE FIRST SECTOR
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-[#080808] text-white">

      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[#252525] px-3 py-3">
        <div className="flex items-center gap-5">
          <span className="font-mono text-[10px] text-[#35d65b]">
            ● AIR °C
          </span>
          <span className="font-mono text-[10px] text-[#ed174c]">
            ● TRACK °C
          </span>
        </div>

        <span className="font-mono text-[9px] text-gray-500">
          {result.currentSector || "REPLAY"}
        </span>
      </div>

      <div className="min-h-0 flex-1 px-2 py-2">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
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
              domain={["auto", "auto"]}
              tick={{ fill: "#888", fontSize: 9 }}
              tickLine={false}
              axisLine={false}
              label={{
                value: "Temperature (°C)",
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
              formatter={(value, name) => [
                value == null ? "—" : `${Number(value).toFixed(1)} °C`,
                name === "air" ? "Air temperature" : "Track temperature",
              ]}
            />

            <Line
              type="monotone"
              dataKey="track"
              name="Track temperature"
              stroke="#ed174c"
              strokeWidth={1.7}
              dot={false}
              activeDot={{ r: 4 }}
              connectNulls
              isAnimationActive={false}
            />

            <Line
              type="monotone"
              dataKey="air"
              name="Air temperature"
              stroke="#35d65b"
              strokeWidth={1.7}
              dot={false}
              activeDot={{ r: 4 }}
              connectNulls
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div className="flex shrink-0 items-center justify-between border-t border-[#252525] px-3 py-2 font-mono text-[9px] text-gray-500">
        <span>DATA: FASTF1 SESSION WEATHER</span>
        <span>{result.points.length} SECTORS REACHED</span>
      </div>
    </div>
  );
}
