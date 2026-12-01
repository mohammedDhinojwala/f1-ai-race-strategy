
"use client";

import { useMemo } from "react";
import { useRaceDataStore } from "../../component/race_data_store";

const COMPOUND_COLORS = {
  SOFT: "#ed0038",
  MEDIUM: "#f2d500",
  HARD: "#f5f5f5",
  INTERMEDIATE: "#32c878",
  WET: "#3198ed",
  UNKNOWN: "#777777",
};

const COMPOUND_TEXT = {
  SOFT: "S",
  MEDIUM: "M",
  HARD: "H",
  INTERMEDIATE: "I",
  WET: "W",
  UNKNOWN: "?",
};

function normalizeCompound(value) {
  const compound = String(value || "UNKNOWN")
    .trim()
    .toUpperCase();

  return COMPOUND_COLORS[compound]
    ? compound
    : "UNKNOWN";
}

function buildDriverStints(records) {
  const sortedRecords = [...records]
    .filter(
      (record) =>
        record.lap_number != null &&
        Number.isFinite(Number(record.lap_number))
    )
    .sort(
      (a, b) =>
        Number(a.lap_number) - Number(b.lap_number)
    );

  const stints = [];

  for (const record of sortedRecords) {
    const lap = Number(record.lap_number);
    const compound = normalizeCompound(record.tyre_compound);
    const stintNumber = record.stint ?? null;

    const previous = stints[stints.length - 1];

    const sameStint =
      previous &&
      (
        stintNumber != null && previous.stintNumber != null
          ? stintNumber === previous.stintNumber
          : compound === previous.compound
      );

    if (sameStint) {
      previous.endLap = lap;
      previous.lapCount += 1;
    } else {
      stints.push({
        stintNumber,
        compound,
        startLap: lap,
        endLap: lap,
        lapCount: 1,
      });
    }
  }

  return stints;
}

export default function TyreStrategyPanel() {
  const data = useRaceDataStore((state) => state.data);
  const loading = useRaceDataStore((state) => state.loading);
  const error = useRaceDataStore((state) => state.error);

  const strategy = useMemo(() => {
    const records = data?.laps?.records || [];
    const drivers = data?.drivers || [];

    if (!records.length || !drivers.length) {
      return {
        rows: [],
        totalLaps: 0,
      };
    }

    const totalLaps = Math.max(
      ...records
        .map((record) => Number(record.lap_number))
        .filter(Number.isFinite)
    );

    const rows = drivers
      .map((driver) => {
        const driverRecords = records.filter(
          (record) =>
            record.driver_code === driver.driver_code
        );

        const stints = buildDriverStints(driverRecords);

        return {
          code: driver.driver_code,
          number: driver.driver_number,
          team: driver.team,
          teamColor: driver.team_colour,
          stints,
          completedLaps: stints.reduce(
            (total, stint) => total + stint.lapCount,
            0
          ),
        };
      })
      .filter((driver) => driver.stints.length > 0)
      .sort((a, b) => {
        const positionA = Number(a.completedLaps);
        const positionB = Number(b.completedLaps);
        return positionB - positionA;
      });

    return {
      rows,
      totalLaps: Number.isFinite(totalLaps) ? totalLaps : 0,
    };
  }, [data]);

  if (loading && !data) {
    return (
      <div className="flex h-full items-center justify-center bg-[#080808] font-mono text-xs text-gray-500">
        LOADING TYRE STRATEGY...
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-full items-center justify-center bg-[#080808] font-mono text-xs text-red-400">
        {String(error)}
      </div>
    );
  }

  if (!strategy.rows.length || !strategy.totalLaps) {
    return (
      <div className="flex h-full items-center justify-center bg-[#080808] font-mono text-xs text-gray-500">
        TYRE STRATEGY DATA UNAVAILABLE
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 w-full flex-col overflow-auto bg-[#080808] text-white">

      {/* STRATEGY ROWS */}

      <div className="min-w-[500px] flex-1 px-3 py-2">

        {strategy.rows.map((driver) => {
          let currentPosition = 0;

          return (
            <div
              key={driver.code}
              className="group flex h-8 items-center gap-3"
            >
              {/* DRIVER CODE */}

              <div className="w-9 shrink-0 font-mono text-[11px] font-bold text-gray-200">
                {driver.code}
              </div>

              {/* STINT BAR */}

              <div className="relative flex h-4 flex-1 overflow-hidden rounded-[3px] bg-[#1c1c1c]">

                {driver.stints.map((stint, index) => {
                  const width =
                    (stint.lapCount / strategy.totalLaps) * 100;

                  const segment = (
                    <div
                      key={`${driver.code}-${index}`}
                      title={`${driver.code} | ${stint.compound} | L${stint.startLap}-L${stint.endLap} | ${stint.lapCount} laps`}
                      className="relative h-full shrink-0 border-r border-black/40 transition-opacity hover:brightness-125"
                      style={{
                        width: `${width}%`,
                        backgroundColor:
                          COMPOUND_COLORS[stint.compound],
                      }}
                    />
                  );

                  currentPosition += stint.lapCount;

                  return segment;
                })}

              </div>

              {/* LAP COUNT */}

              <div className="w-8 shrink-0 text-right font-mono text-[9px] text-gray-600 opacity-0 transition-opacity group-hover:opacity-100">
                {driver.completedLaps}
              </div>
            </div>
          );
        })}

      </div>

      {/* COMPOUND LEGEND */}

      <div className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-2 border-t border-[#252525] px-4 py-3">

        {Object.entries(COMPOUND_COLORS)
          .filter(([compound]) => compound !== "UNKNOWN")
          .map(([compound, color]) => (
            <div
              key={compound}
              className="flex items-center gap-2"
            >
              <span
                className="h-2.5 w-2.5 rounded-[2px]"
                style={{ backgroundColor: color }}
              />

              <span className="font-mono text-[9px] text-gray-500">
                {compound}
              </span>
            </div>
          ))}

      </div>..

      {/* FOOTER */}

      <div className="flex shrink-0 items-center justify-between border-t border-[#252525] px-4 py-2 font-mono text-[9px] text-gray-600">
        <span>DATA: FASTF1 TYRE & LAP RECORDS</span>
        <span>
          {strategy.rows.length} DRIVERS // {strategy.totalLaps} LAPS
        </span>
      </div>

    </div>
  );
}
