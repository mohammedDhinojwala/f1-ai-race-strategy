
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
  Customized,
} from "recharts";

import { useRaceDataStore } from "../../component/race_data_store";
import { useReplayStore } from "../../component/replay_store";

const SAFETY_MARGIN_SECONDS = 2;

function getLapAtTime(history, time) {
  return history.find((lap) => {
    const start = Number(lap.lap_start);
    const end = Number(lap.lap_end);

    return (
      Number.isFinite(start) &&
      Number.isFinite(end) &&
      time >= start &&
      time <= end
    );
  });
}

function calculatePitLoss(records) {
  const durations = records
    .map((record) => {
      const pitIn = Number(record.pit_in);
      const pitOut = Number(record.pit_out);

      if (
        !Number.isFinite(pitIn) ||
        !Number.isFinite(pitOut) ||
        pitOut <= pitIn
      ) {
        return null;
      }

      return pitOut - pitIn;
    })
    .filter((value) => value != null && value > 0 && value < 180)
    .sort((a, b) => a - b);

  if (!durations.length) return null;

  const middle = Math.floor(durations.length / 2);

  return durations.length % 2
    ? durations[middle]
    : (durations[middle - 1] + durations[middle]) / 2;
}

export default function UndercutWindowPanel() {
  const data = useRaceDataStore((state) => state.data);

  const replayStartTime = useReplayStore((state) => state.startTime);
  const replayElapsedS = useReplayStore((state) => state.replayElapsedS);

  const currentTimestamp =
    replayStartTime == null
      ? null
      : Number(replayStartTime) + Number(replayElapsedS || 0);

  const [selectedDriver, setSelectedDriver] = useState("");

  const drivers = data?.drivers || [];
  const lapRecords = data?.laps?.records || [];
  const gapSamples = data?.timing?.gap_timeline?.samples || [];

  const activeDriver = drivers.some(
    (driver) => driver.driver_code === selectedDriver
  )
    ? selectedDriver
    : drivers[0]?.driver_code || "";

  const history = data?.timing?.timeline?.[activeDriver] || [];

  const result = useMemo(() => {
    if (!activeDriver || !history.length || !gapSamples.length) {
      return {
        points: [],
        pitLoss: null,
        threshold: null,
        opportunity: null,
        currentLap: null,
      };
    }

    const pitLoss = calculatePitLoss(lapRecords);

    const threshold =
      pitLoss == null
        ? null
        : Math.max(0, pitLoss - SAFETY_MARGIN_SECONDS);

    const points = [];

    for (const sample of gapSamples) {
      const time = Number(sample.time);
      const gap = sample.gaps?.[activeDriver];

      if (
        !Number.isFinite(time) ||
        gap == null ||
        !Number.isFinite(Number(gap))
      ) {
        continue;
      }

      // Replay synchronisation: hide all future samples.
      if (
        currentTimestamp != null &&
        time > currentTimestamp
      ) {
        continue;
      }

      const lap = getLapAtTime(history, time);

      if (!lap) continue;

      const lapStart = Number(lap.lap_start);
      const lapEnd = Number(lap.lap_end);

      const lapDuration = lapEnd - lapStart;

      if (!Number.isFinite(lapDuration) || lapDuration <= 0) {
        continue;
      }

      const progress = Math.max(
        0,
        Math.min(1, (time - lapStart) / lapDuration)
      );

      const lapProgress =
        Number(lap.lap_number) + progress;

      points.push({
        time,
        lap: Number(lap.lap_number),
        lapProgress,
        gap: Number(gap),
        isCurrent:
          currentTimestamp != null &&
          time <= currentTimestamp &&
          (
            currentTimestamp - time < 1.5
          ),
      });
    }

    points.sort((a, b) => a.time - b.time);

    const eligible = threshold == null
      ? []
      : points.filter((point) => point.gap < threshold);

    const opportunity = eligible.length
      ? {
          startLap: eligible[0].lap,
          endLap: eligible[eligible.length - 1].lap,
          open: true,
        }
      : {
          startLap: null,
          endLap: null,
          open: false,
        };

    const currentLapRecord =
      currentTimestamp == null
        ? null
        : getLapAtTime(history, currentTimestamp);

    return {
      points,
      pitLoss,
      threshold,
      opportunity,
      currentLap: currentLapRecord
        ? Number(currentLapRecord.lap_number)
        : null,
    };
  }, [
    activeDriver,
    history,
    gapSamples,
    lapRecords,
    currentTimestamp,
  ]);

  if (!drivers.length) {
    return (
      <div className="flex h-full items-center justify-center bg-[#080808] font-mono text-xs text-gray-500">
        DRIVER DATA UNAVAILABLE
      </div>
    );
  }

  if (!gapSamples.length) {
    return (
      <div className="flex h-full items-center justify-center bg-[#080808] font-mono text-xs text-gray-500">
        GAP TIMELINE UNAVAILABLE
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-[#080808] text-white">

      {/* HEADER */}

      <div className="flex shrink-0 flex-wrap items-center gap-3 px-3 py-3">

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

        <span className="font-mono text-[9px] text-gray-400">
          {result.pitLoss == null
            ? "PIT LOSS UNAVAILABLE"
            : `PIT LOSS ${result.pitLoss.toFixed(1)}s`}
        </span>

        <span className="font-mono text-[9px] text-yellow-500">
          {result.threshold == null
            ? "WINDOW THRESHOLD UNAVAILABLE"
            : `WINDOW < ${result.threshold.toFixed(1)}s`}
        </span>

        <span className="ml-auto font-mono text-[9px] text-gray-500">
          {result.opportunity?.open
            ? `OPEN L${result.opportunity.startLap}-L${result.opportunity.endLap}`
            : "NO CURRENT OPPORTUNITY"}
        </span>
      </div>

      {/* CHART */}

      {result.points.length === 0 ? (
        <div className="flex min-h-0 flex-1 items-center justify-center font-mono text-xs text-gray-600">
          WAITING FOR REPLAY DATA
        </div>
      ) : (
        <div className="min-h-0 flex-1 px-2 pb-2">

          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={result.points}
              margin={{
                top: 16,
                right: 24,
                left: 4,
                bottom: 14,
              }}
            >
              <CartesianGrid
                stroke="#252525"
                strokeDasharray="2 4"
                vertical
              />

              <XAxis
                dataKey="lapProgress"
                type="number"
                domain={["dataMin", "dataMax"]}
                tick={{ fill: "#888", fontSize: 9 }}
                tickLine={false}
                axisLine={{ stroke: "#444" }}
                tickFormatter={(value) => Math.floor(value)}
                label={{
                  value: "Lap",
                  position: "insideBottom",
                  offset: -5,
                  fill: "#888",
                  fontSize: 10,
                }}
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
                labelFormatter={(value) =>
                  `Lap ${Number(value).toFixed(2)}`
                }
                formatter={(value) => [
                  `${Number(value).toFixed(2)}s`,
                  "Gap ahead",
                ]}
              />

              {result.threshold != null && (
                <ReferenceLine
                  y={result.threshold}
                  stroke="#e5a500"
                  strokeDasharray="5 4"
                  strokeWidth={1}
                  label={{
                    value: "Window ceiling",
                    fill: "#e5a500",
                    fontSize: 9,
                    position: "insideTopRight",
                  }}
                />
              )}

              {result.currentLap != null && (
                <ReferenceLine
                  x={result.currentLap}
                  stroke="#ffffff"
                  strokeDasharray="4 4"
                  strokeWidth={1}
                />
              )}

              <Line
                type="monotone"
                dataKey="gap"
                name="Gap ahead"
                stroke="#ed174c"
                strokeWidth={1.8}
                dot={false}
                activeDot={{
                  r: 4,
                  fill: "#ffffff",
                  stroke: "#ed174c",
                  strokeWidth: 2,
                }}
                isAnimationActive={false}
                connectNulls
              />
            </LineChart>
          </ResponsiveContainer>

        </div>
      )}

      {/* FOOTER */}

      <div className="flex shrink-0 items-center justify-between border-t border-[#252525] px-3 py-2 font-mono text-[9px] text-gray-600">
        <span>DATA: FASTF1 TELEMETRY GAP ESTIMATES</span>
        <span>
          {result.currentLap != null
            ? `CURRENT LAP ${result.currentLap}`
            : "REPLAY NOT POSITIONED"}
        </span>
      </div>
    </div>
  );
}
