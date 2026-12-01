
"use client";

import { useEffect, useMemo, useState } from "react";
import { useRaceDataStore } from "../../component/race_data_store";
import { useReplayStore } from "../../component/replay_store";

const COMPOUND_COLORS = {
  SOFT: "#ed174c",
  MEDIUM: "#f5d442",
  HARD: "#e5e7eb",
  INTERMEDIATE: "#39c879",
  WET: "#3198ed",
  UNKNOWN: "#888888",
};

function normalizeCompound(value) {
  return String(value || "UNKNOWN").trim().toUpperCase();
}

function getCompoundColor(compound) {
  return (
    COMPOUND_COLORS[compound] ||
    COMPOUND_COLORS.UNKNOWN
  );
}

function formatLapTime(value) {
  return Number.isFinite(value)
    ? `${value.toFixed(3)}s`
    : "—";
}

export default function StintSummaryPanel() {
  const data = useRaceDataStore((state) => state.data);
  const loading = useRaceDataStore((state) => state.loading);
  const error = useRaceDataStore((state) => state.error);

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

  const [selectedDriver, setSelectedDriver] = useState("");

  // --------------------------------------------------
  // DRIVER LIST
  // --------------------------------------------------

  const drivers = useMemo(() => {
    return (data?.drivers || [])
      .map((driver) => driver.driver_code)
      .filter(Boolean);
  }, [data]);

  useEffect(() => {
    if (!drivers.length) return;

    setSelectedDriver((previous) =>
      drivers.includes(previous) ? previous : drivers[0]
    );
  }, [drivers]);

  // --------------------------------------------------
  // COMPLETED LAPS
  // --------------------------------------------------

  const completedLapNumbers = useMemo(() => {
    if (currentTimestamp == null) return null;

    const history =
      data?.timing?.timeline?.[selectedDriver] || [];

    return new Set(
      history
        .filter(
          (lap) =>
            lap.lap_end != null &&
            lap.lap_end <= currentTimestamp
        )
        .map((lap) => Number(lap.lap_number))
    );
  }, [data, selectedDriver, currentTimestamp]);

  // --------------------------------------------------
  // BUILD STINTS
  // --------------------------------------------------

  const stints = useMemo(() => {
    if (!selectedDriver) return [];

    const records = (data?.laps?.records || [])
      .filter((record) => {
        if (record.driver_code !== selectedDriver) {
          return false;
        }

        if (
          completedLapNumbers &&
          !completedLapNumbers.has(Number(record.lap_number))
        ) {
          return false;
        }

        return (
          Number.isFinite(Number(record.lap_number)) &&
          record.lap_number != null
        );
      })
      .map((record) => ({
        lap: Number(record.lap_number),

        // Correct backend field
        compound: normalizeCompound(record.tyre_compound),

        // Correct backend field
        stintNumber: record.stint ?? null,

        // Correct backend field
        lapTime:
          typeof record.lap_time_seconds === "number" &&
          Number.isFinite(record.lap_time_seconds)
            ? record.lap_time_seconds
            : null,
      }))
      .sort((a, b) => a.lap - b.lap);

    const groups = [];

    for (const record of records) {
      const previous = groups[groups.length - 1];

      const sameStint =
        previous &&
        record.stintNumber != null &&
        previous.stintNumber != null &&
        record.stintNumber === previous.stintNumber;

      if (sameStint) {
        previous.endLap = record.lap;
        previous.laps.push(record);
      } else {
        groups.push({
          stintNumber: record.stintNumber,
          compound: record.compound,
          startLap: record.lap,
          endLap: record.lap,
          laps: [record],
        });
      }
    }

    return groups.map((group, index) => {
      const validTimes = group.laps
        .map((lap) => lap.lapTime)
        .filter(
          (time) =>
            Number.isFinite(time) && time > 0
        );

      const averageLap =
        validTimes.length > 0
          ? validTimes.reduce(
              (sum, time) => sum + time,
              0
            ) / validTimes.length
          : null;

      return {
        ...group,
        number: index + 1,
        lapCount: group.laps.length,
        averageLap,
      };
    });
  }, [data, selectedDriver, completedLapNumbers]);

  // --------------------------------------------------
  // LOADING AND ERROR STATES
  // --------------------------------------------------

  if (loading && !data) {
    return (
      <div className="flex h-full items-center justify-center font-mono text-xs text-gray-500">
        LOADING STINT DATA...
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-full items-center justify-center font-mono text-xs text-red-400">
        {String(error)}
      </div>
    );
  }

  if (!data?.laps?.records?.length) {
    return (
      <div className="flex h-full items-center justify-center font-mono text-xs text-gray-500">
        STINT DATA UNAVAILABLE.
      </div>
    );
  }

  // --------------------------------------------------
  // RENDER
  // --------------------------------------------------

  return (
    <div className="flex h-full min-h-0 w-full flex-col overflow-auto bg-[#080808] text-white">

      {/* DRIVER SELECTOR */}

      <div className="flex shrink-0 items-center gap-3 border-b border-[#252525] px-3 py-3">
        <span className="font-mono text-[10px] tracking-wider text-gray-500">
          DRIVER
        </span>

        <select
          value={selectedDriver}
          onChange={(event) =>
            setSelectedDriver(event.target.value)
          }
          className="rounded-md border border-[#333] bg-[#171717] px-3 py-1.5 font-mono text-xs text-white outline-none focus:border-[#ed0038]"
        >
          {drivers.map((driver) => (
            <option key={driver} value={driver}>
              {driver}
            </option>
          ))}
        </select>

        <span className="ml-auto font-mono text-[9px] text-gray-600">
          {stints.length} STINTS
        </span>
      </div>

      {/* TABLE */}

      <div className="min-w-[620px] flex-1">

        <div className="grid grid-cols-[0.55fr_1.6fr_0.9fr_0.9fr_0.8fr_1.2fr] gap-2 border-b border-[#292929] px-3 py-2.5 font-mono text-[9px] tracking-wider text-gray-500">
          <span>STINT</span>
          <span>COMPOUND</span>
          <span>START</span>
          <span>END</span>
          <span>LAPS</span>
          <span className="text-right">AVG LAP</span>
        </div>

        {stints.length === 0 ? (
          <div className="flex h-40 items-center justify-center font-mono text-[10px] text-gray-600">
            NO STINT DATA AVAILABLE
          </div>
        ) : (
          stints.map((stint) => {
            const color = getCompoundColor(stint.compound);

            return (
              <div
                key={`${selectedDriver}-${stint.number}-${stint.startLap}`}
                className="grid grid-cols-[0.55fr_1.6fr_0.9fr_0.9fr_0.8fr_1.2fr] items-center gap-2 border-b border-[#202020] px-3 py-2.5 transition-colors hover:bg-[#151515]"
              >
                <span className="font-mono text-xs text-white">
                  {stint.number}
                </span>

                {/* COMPOUND */}

                <span className="flex items-center gap-2">
                  <span
                    className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full text-[8px] font-bold"
                    style={{
                      backgroundColor: color,
                      color:
                        stint.compound === "HARD" ||
                        stint.compound === "MEDIUM"
                          ? "#111"
                          : "#fff",
                    }}
                  >
                    {stint.compound === "INTERMEDIATE"
                      ? "I"
                      : stint.compound === "UNKNOWN"
                        ? "?"
                        : stint.compound[0]}
                  </span>

                  <span
                    className="font-mono text-[11px] font-semibold"
                    style={{ color }}
                  >
                    {stint.compound}
                  </span>
                </span>

                {/* START */}

                <span className="font-mono text-[11px] text-gray-400">
                  L{stint.startLap}
                </span>

                {/* END */}

                <span className="font-mono text-[11px] text-gray-400">
                  L{stint.endLap}
                </span>

                {/* LAPS */}

                <span className="font-mono text-[11px] text-gray-300">
                  {stint.lapCount}
                </span>

                {/* AVERAGE LAP */}

                <span className="text-right font-mono text-[11px] font-semibold text-white">
                  {formatLapTime(stint.averageLap)}
                </span>
              </div>
            );
          })
        )}
      </div>

      {/* FOOTER */}

      <div className="flex shrink-0 items-center justify-between border-t border-[#252525] px-3 py-2 font-mono text-[9px] text-gray-600">
        <span>DATA: FASTF1 LAP RECORDS</span>
        <span>
          {selectedDriver || "—"} 
        </span>
      </div>
    </div>
  );
}
