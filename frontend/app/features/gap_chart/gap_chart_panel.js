"use client";

import { useMemo, useState } from "react";

import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from "recharts";

import { useRaceDataStore } from "../../component/race_data_store";
import { useReplayStore } from "../../component/replay_store";

// Find the latest gap sample at or before a timestamp.
function findGapSample(samples, timestamp) {
  if (!Array.isArray(samples) || timestamp == null) return null;

  let low = 0;
  let high = samples.length - 1;
  let match = null;

  while (low <= high) {
    const mid = Math.floor((low + high) / 2);

    if (samples[mid].time <= timestamp) {
      match = samples[mid];
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  return match;
}

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;

  const ahead = payload.find(
    (item) => item.dataKey === "gapAhead"
  )?.value;

  const behind = payload.find(
    (item) => item.dataKey === "gapBehind"
  )?.value;

  return (
    <div className="rounded-xl border border-[#303030] bg-[#151515]/95 px-4 py-3 shadow-xl backdrop-blur-md">
      <div className="mb-3 font-mono text-xs text-gray-400">
        LAP {label}
      </div>

      <div className="space-y-2 font-mono text-xs">
        <div className="flex items-center justify-between gap-6">
          <span className="text-rose-500">Gap ahead</span>
          <span className="text-white">
            {ahead == null ? "—" : `${ahead.toFixed(2)}s`}
          </span>
        </div>

        <div className="flex items-center justify-between gap-6">
          <span className="text-lime-400">Gap behind</span>
          <span className="text-white">
            {behind == null ? "—" : `${behind.toFixed(2)}s`}
          </span>
        </div>
      </div>
    </div>
  );
}

export default function GapChartPanel() {
  const timing = useRaceDataStore(
    (state) => state.data?.timing
  );

  const loading = useRaceDataStore(
    (state) => state.loading
  );

  const error = useRaceDataStore(
    (state) => state.error
  );

  // Read the existing shared replay clock.
  const replayStartTime = useReplayStore(
    (state) => state.startTime
  );

  const replayElapsedS = useReplayStore(
    (state) => state.replayElapsedS
  );

  const currentTimestamp =
    replayStartTime == null
      ? null
      : replayStartTime + replayElapsedS;

  const drivers = timing?.records || [];
  const gapTimeline = timing?.gap_timeline;
  const samples = gapTimeline?.samples || [];

  const [selectedDriver, setSelectedDriver] = useState("");

  // Use the first available driver until the user selects another.
  const activeDriver =
    drivers.find(
      (driver) => driver.driver_code === selectedDriver
    )?.driver_code || drivers[0]?.driver_code || "";

  // Build one chart point per lap, using the replay timestamp.
  const chartData = useMemo(() => {
    if (
      !timing?.available ||
      !gapTimeline?.available ||
      !Array.isArray(samples) ||
      !activeDriver ||
      currentTimestamp == null
    ) {
      return [];
    }

    const history = timing.timeline?.[activeDriver] || [];

    if (!history.length) return [];

    const points = [];

    for (const lap of history) {
      if (
        lap.lap_start == null ||
        lap.lap_start > currentTimestamp
      ) {
        continue;
      }

      const isCompleted =
        lap.lap_end != null &&
        lap.lap_end <= currentTimestamp;

      const targetTime = isCompleted
        ? lap.lap_end
        : currentTimestamp;

      const sample = findGapSample(samples, targetTime);

      if (!sample || !Array.isArray(sample.order)) {
        continue;
      }

      const driverIndex = sample.order.indexOf(activeDriver);

      if (driverIndex === -1) continue;

      const aheadGap = sample.gaps?.[activeDriver];

      // The next driver in the running order is immediately behind.
      const behindDriver = sample.order[driverIndex + 1];

      const behindGap =
        behindDriver != null
          ? sample.gaps?.[behindDriver]
          : null;

      points.push({
        lap: lap.lap_number,
        gapAhead:
          typeof aheadGap === "number"
            ? aheadGap
            : null,
        gapBehind:
          typeof behindGap === "number"
            ? behindGap
            : null,
      });

      // Only include one point for the current incomplete lap.
      if (!isCompleted) break;
    }

    return points;
  }, [
    timing,
    gapTimeline,
    samples,
    activeDriver,
    currentTimestamp,
  ]);

  const currentLap =
    chartData.length > 0
      ? chartData[chartData.length - 1].lap
      : null;

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center text-xs font-mono text-gray-500">
        LOADING GAP DATA...
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-full items-center justify-center text-xs font-mono text-red-400">
        {error}
      </div>
    );
  }

  if (!gapTimeline?.available) {
    return (
      <div className="flex h-full items-center justify-center text-xs font-mono text-gray-500">
        GAP TELEMETRY IS NOT AVAILABLE FOR THIS RACE.
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 w-full flex-col gap-3">

      {/* DRIVER SELECTOR */}
      <div className="flex shrink-0 items-center gap-3">
        <label
          htmlFor="gap-driver"
          className="text-xs text-gray-400"
        >
          Driver
        </label>

        <select
          id="gap-driver"
          value={activeDriver}
          onChange={(event) =>
            setSelectedDriver(event.target.value)
          }
          className="rounded-lg border border-[#303030] bg-[#151515] px-3 py-2 text-xs font-mono text-white outline-none transition-colors hover:border-gray-500 focus:border-rose-500"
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

        <span className="ml-auto text-[10px] font-mono text-gray-600">
          {currentLap != null ? `LAP ${currentLap}` : "WAITING"}
        </span>
      </div>

      {/* GAP CHART */}
      <div className="min-h-0 min-w-0 flex-1">
        {chartData.length === 0 ? (
          <div className="flex h-full items-center justify-center text-xs font-mono text-gray-600">
            NO GAP DATA AT THIS REPLAY POSITION.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={chartData}
              margin={{
                top: 12,
                right: 12,
                left: 0,
                bottom: 8,
              }}
            >
              <CartesianGrid
                stroke="#292929"
                strokeDasharray="2 5"
                vertical
              />

              <XAxis
                dataKey="lap"
                type="number"
                domain={["dataMin", "dataMax"]}
                allowDecimals={false}
                tick={{ fill: "#777", fontSize: 11 }}
                axisLine={{ stroke: "#555" }}
                tickLine={{ stroke: "#555" }}
                label={{
                  value: "Lap",
                  position: "insideBottom",
                  offset: -4,
                  fill: "#888",
                  fontSize: 11,
                }}
              />

              <YAxis
                type="number"
                domain={[0, "auto"]}
                tick={{ fill: "#777", fontSize: 11 }}
                axisLine={{ stroke: "#555" }}
                tickLine={{ stroke: "#555" }}
                width={38}
                label={{
                  value: "Gap (s)",
                  angle: -90,
                  position: "insideLeft",
                  fill: "#888",
                  fontSize: 11,
                }}
              />

              <Tooltip
                content={<CustomTooltip />}
                cursor={{
                  stroke: "#999",
                  strokeDasharray: "4 4",
                }}
              />

              {currentLap != null && (
                <ReferenceLine
                  x={currentLap}
                  stroke="#888"
                  strokeDasharray="4 4"
                  strokeOpacity={0.7}
                />
              )}

              <Line
                type="monotone"
                dataKey="gapAhead"
                name="Gap ahead"
                stroke="#f0003c"
                strokeWidth={2}
                dot={false}
                activeDot={{
                  r: 4,
                  fill: "#f0003c",
                  stroke: "#fff",
                  strokeWidth: 1,
                }}
                connectNulls={false}
                isAnimationActive={false}
              />

              <Line
                type="monotone"
                dataKey="gapBehind"
                name="Gap behind"
                stroke="#65f044"
                strokeWidth={2}
                dot={false}
                activeDot={{
                  r: 4,
                  fill: "#65f044",
                  stroke: "#fff",
                  strokeWidth: 1,
                }}
                connectNulls={false}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* LEGEND */}
      <div className="flex shrink-0 items-center justify-center gap-6 border-t border-[#242424] pt-3">
        <div className="flex items-center gap-2 text-[11px] font-mono text-rose-500">
          <span className="h-[2px] w-5 bg-rose-500" />
          Gap ahead
        </div>

        <div className="flex items-center gap-2 text-[11px] font-mono text-lime-400">
          <span className="h-[2px] w-5 bg-lime-400" />
          Gap behind
        </div>
      </div>
    </div>
  );
}