"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRaceDataStore } from "../../component/race_data_store";
import { useReplayStore } from "../../component/replay_store";

const COLORS = {
  s1: "#39ef25",
  s2: "#f5a623",
  s3: "#f00038",
};

const CHART_MARGIN = {
  top: 18,
  right: 16,
  bottom: 38,
  left: 44,
};

function formatTime(value) {
  return Number.isFinite(value) ? `${value.toFixed(3)}s` : "—";
}

export default function SectorTimesPanel() {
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

  const containerRef = useRef(null);

  const [size, setSize] = useState({
    width: 700,
    height: 420,
  });

  const [selectedDriver, setSelectedDriver] = useState("");
  const [hover, setHover] = useState(null);

  // --------------------------------------------------
  // RESPONSIVE CHART SIZE
  // --------------------------------------------------

  useEffect(() => {
    const element = containerRef.current;

    if (!element) return;

    const observer = new ResizeObserver(([entry]) => {
      setSize({
        width: Math.max(320, entry.contentRect.width),
        height: Math.max(280, entry.contentRect.height),
      });
    });

    observer.observe(element);

    return () => observer.disconnect();
  }, []);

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
  // COMPLETED LAP HISTORY
  // --------------------------------------------------

  const completedLapNumbers = useMemo(() => {
    const history =
      data?.timing?.timeline?.[selectedDriver] || [];

    if (currentTimestamp == null) return [];

    return history
      .filter(
        (lap) =>
          lap.lap_end != null &&
          lap.lap_end <= currentTimestamp
      )
      .map((lap) => Number(lap.lap_number));
  }, [data, selectedDriver, currentTimestamp]);

  // --------------------------------------------------
  // SECTOR DATA
  // --------------------------------------------------

  const laps = useMemo(() => {
    if (!selectedDriver || currentTimestamp == null) {
      return [];
    }

    const completed = new Set(completedLapNumbers);

    return (data?.laps?.records || [])
      .filter((record) => {
        return (
          record.driver_code === selectedDriver &&
          completed.has(Number(record.lap_number))
        );
      })
      .map((record) => ({
        lap: Number(record.lap_number),
        s1: Number(record.sector_1_seconds),
        s2: Number(record.sector_2_seconds),
        s3: Number(record.sector_3_seconds),
      }))
      .filter(
        (lap) =>
          Number.isFinite(lap.lap) &&
          Number.isFinite(lap.s1) &&
          Number.isFinite(lap.s2) &&
          Number.isFinite(lap.s3) &&
          lap.s1 > 0 &&
          lap.s2 > 0 &&
          lap.s3 > 0
      )
      .sort((a, b) => a.lap - b.lap);
  }, [
    data,
    selectedDriver,
    completedLapNumbers,
    currentTimestamp,
  ]);

  // --------------------------------------------------
  // PERSONAL BEST SECTORS
  // --------------------------------------------------

  const personalBest = useMemo(() => {
    if (!laps.length) {
      return {
        s1: null,
        s2: null,
        s3: null,
      };
    }

    return {
      s1: Math.min(...laps.map((lap) => lap.s1)),
      s2: Math.min(...laps.map((lap) => lap.s2)),
      s3: Math.min(...laps.map((lap) => lap.s3)),
    };
  }, [laps]);

  // --------------------------------------------------
  // CHART DIMENSIONS
  // --------------------------------------------------

  const maxLap = Math.max(
    1,
    ...laps.map((lap) => lap.lap)
  );

  const maxSectorTotal = Math.max(
    1,
    ...laps.map((lap) => lap.s1 + lap.s2 + lap.s3)
  );

  const yMax = Math.ceil(maxSectorTotal / 20) * 20;

  const plotWidth =
    size.width - CHART_MARGIN.left - CHART_MARGIN.right;

  const plotHeight =
    size.height - CHART_MARGIN.top - CHART_MARGIN.bottom;

  const xStep = plotWidth / Math.max(maxLap, 1);

  const barWidth = Math.max(
    3,
    Math.min(28, xStep * 0.78)
  );

  const xForLap = (lap) =>
    CHART_MARGIN.left +
    ((lap - 0.5) / Math.max(maxLap, 1)) * plotWidth;

  const yForValue = (value) =>
    CHART_MARGIN.top +
    plotHeight -
    (value / yMax) * plotHeight;

  // --------------------------------------------------
  // HOVER
  // --------------------------------------------------

  function handleMouseMove(event) {
    if (!laps.length) return;

    const rect = event.currentTarget.getBoundingClientRect();

    const mouseX =
      ((event.clientX - rect.left) / rect.width) * size.width;

    const chartX = mouseX - CHART_MARGIN.left;

    const lapPosition =
      (chartX / plotWidth) * maxLap + 0.5;

    let nearest = null;
    let nearestDistance = Infinity;

    for (const lap of laps) {
      const distance = Math.abs(lap.lap - lapPosition);

      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearest = lap;
      }
    }

    if (nearest && nearestDistance < 1.2) {
      setHover(nearest);
    } else {
      setHover(null);
    }
  }

  // --------------------------------------------------
  // STATES
  // --------------------------------------------------

  if (loading && !data) {
    return (
      <div className="flex h-full items-center justify-center font-mono text-xs text-gray-500">
        LOADING SECTOR DATA...
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-full items-center justify-center font-mono text-xs text-red-400">
        {error}
      </div>
    );
  }

  if (!data?.laps?.records?.length) {
    return (
      <div className="flex h-full items-center justify-center font-mono text-xs text-gray-500">
        SECTOR DATA UNAVAILABLE.
      </div>
    );
  }

  // --------------------------------------------------
  // RENDER
  // --------------------------------------------------

  return (
    <div className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-[#080808]">

      {/* DRIVER AND PERSONAL BEST */}

      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[#252525] px-3 py-3">

        <div className="flex items-center gap-2">
          <span className="font-mono text-[10px] text-gray-500">
            DRIVER
          </span>

          <select
            value={selectedDriver}
            onChange={(event) => {
              setSelectedDriver(event.target.value);
              setHover(null);
            }}
            className="rounded-lg border border-[#333] bg-[#171717] px-3 py-2 font-mono text-xs text-white outline-none transition-colors hover:border-gray-500 focus:border-[#ed0038]"
          >
            {drivers.map((driver) => (
              <option key={driver} value={driver}>
                {driver}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 font-mono text-[10px]">
          <span className="text-gray-500">PB</span>

          <span style={{ color: COLORS.s1 }}>
            S1 {formatTime(personalBest.s1)}
          </span>

          <span style={{ color: COLORS.s2 }}>
            S2 {formatTime(personalBest.s2)}
          </span>

          <span style={{ color: COLORS.s3 }}>
            S3 {formatTime(personalBest.s3)}
          </span>
        </div>
      </div>

      {/* CHART */}

      <div
        ref={containerRef}
        className="relative min-h-0 flex-1 overflow-hidden p-2"
      >
        {laps.length === 0 ? (
          <div className="flex h-full items-center justify-center font-mono text-xs text-gray-600">
            {currentTimestamp == null
              ? "START REPLAY TO VIEW SECTOR TIMES"
              : "NO COMPLETED SECTOR DATA AT THIS REPLAY TIME"}
          </div>
        ) : (
          <>
            <svg
              viewBox={`0 0 ${size.width} ${size.height}`}
              preserveAspectRatio="none"
              className="h-full w-full"
              onMouseMove={handleMouseMove}
              onMouseLeave={() => setHover(null)}
            >
              {/* Y GRID */}

              {Array.from(
                { length: 6 },
                (_, index) => (yMax / 5) * index
              ).map((value) => {
                const y = yForValue(value);

                return (
                  <g key={`y-${value}`}>
                    <line
                      x1={CHART_MARGIN.left}
                      x2={size.width - CHART_MARGIN.right}
                      y1={y}
                      y2={y}
                      stroke="#292929"
                      strokeDasharray="2 5"
                    />

                    <text
                      x={CHART_MARGIN.left - 7}
                      y={y + 3}
                      textAnchor="end"
                      fill="#858b94"
                      fontSize="10"
                      fontFamily="monospace"
                    >
                      {value.toFixed(0)}
                    </text>
                  </g>
                );
              })}

              {/* X GRID */}

              {laps.map((lap) => {
                const x = xForLap(lap.lap);

                return (
                  <g key={`x-${lap.lap}`}>
                    <line
                      x1={x}
                      x2={x}
                      y1={CHART_MARGIN.top}
                      y2={size.height - CHART_MARGIN.bottom}
                      stroke="#202020"
                      strokeDasharray="2 5"
                    />

                    <text
                      x={x}
                      y={size.height - CHART_MARGIN.bottom + 15}
                      textAnchor="middle"
                      fill="#858b94"
                      fontSize="9"
                      fontFamily="monospace"
                    >
                      {lap.lap}
                    </text>
                  </g>
                );
              })}

              {/* STACKED SECTOR BARS */}

              {laps.map((lap) => {
                const x = xForLap(lap.lap) - barWidth / 2;

                const s1Height = (lap.s1 / yMax) * plotHeight;
                const s2Height = (lap.s2 / yMax) * plotHeight;
                const s3Height = (lap.s3 / yMax) * plotHeight;

                const bottom = size.height - CHART_MARGIN.bottom;

                const s1Y = bottom - s1Height;
                const s2Y = s1Y - s2Height;
                const s3Y = s2Y - s3Height;

                const isHovered = hover?.lap === lap.lap;

                return (
                  <g
                    key={`lap-${lap.lap}`}
                    opacity={
                      hover && !isHovered ? 0.62 : 1
                    }
                  >
                    <rect
                      x={x}
                      y={s1Y}
                      width={barWidth}
                      height={s1Height}
                      fill={COLORS.s1}
                      rx="1"
                    />

                    <rect
                      x={x}
                      y={s2Y}
                      width={barWidth}
                      height={s2Height}
                      fill={COLORS.s2}
                      rx="1"
                    />

                    <rect
                      x={x}
                      y={s3Y}
                      width={barWidth}
                      height={s3Height}
                      fill={COLORS.s3}
                      rx="1"
                    />

                    {isHovered && (
                      <rect
                        x={x - 2}
                        y={s3Y - 2}
                        width={barWidth + 4}
                        height={s1Height + s2Height + s3Height + 4}
                        fill="none"
                        stroke="#d5d5d5"
                        strokeWidth="1"
                        rx="3"
                      />
                    )}
                  </g>
                );
              })}

              {/* AXES */}

              <line
                x1={CHART_MARGIN.left}
                x2={CHART_MARGIN.left}
                y1={CHART_MARGIN.top}
                y2={size.height - CHART_MARGIN.bottom}
                stroke="#858585"
              />

              <line
                x1={CHART_MARGIN.left}
                x2={size.width - CHART_MARGIN.right}
                y1={size.height - CHART_MARGIN.bottom}
                y2={size.height - CHART_MARGIN.bottom}
                stroke="#858585"
              />

              {/* AXIS LABEL */}

              <text
                x={CHART_MARGIN.left + plotWidth / 2}
                y={size.height - 5}
                textAnchor="middle"
                fill="#858b94"
                fontSize="10"
                fontFamily="monospace"
              >
                LAP
              </text>
            </svg>

            {/* HOVER TOOLTIP */}

            {hover && (
              <div
                className="pointer-events-none absolute z-10 w-[155px] rounded-xl border border-white/10 bg-[#171717]/95 px-3 py-2.5 shadow-xl backdrop-blur-md"
                style={{
                  left: `${Math.min(
                    Math.max(
                      8,
                      (xForLap(hover.lap) / size.width) * 100 + 2
                    ),
                    100 - (165 / size.width) * 100
                  )}%`,
                  top: "12px",
                }}
              >
                <div className="mb-2 border-b border-white/10 pb-1.5 font-mono text-[10px] text-gray-300">
                  LAP {hover.lap} · {selectedDriver}
                </div>

                <div className="space-y-2 font-mono text-[10px]">
                  <div className="flex justify-between">
                    <span style={{ color: COLORS.s1 }}>S1</span>
                    <span className="text-white">
                      {formatTime(hover.s1)}
                    </span>
                  </div>

                  <div className="flex justify-between">
                    <span style={{ color: COLORS.s2 }}>S2</span>
                    <span className="text-white">
                      {formatTime(hover.s2)}
                    </span>
                  </div>

                  <div className="flex justify-between">
                    <span style={{ color: COLORS.s3 }}>S3</span>
                    <span className="text-white">
                      {formatTime(hover.s3)}
                    </span>
                  </div>

                  <div className="mt-1 flex justify-between border-t border-white/10 pt-2">
                    <span className="text-gray-500">TOTAL</span>
                    <span className="text-white">
                      {formatTime(hover.s1 + hover.s2 + hover.s3)}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* LEGEND */}

      <div className="flex shrink-0 items-center justify-center gap-5 border-t border-[#252525] py-3 font-mono text-[10px]">

        <span className="flex items-center gap-2" style={{ color: COLORS.s1 }}>
          <span className="h-3 w-3 rounded-sm" style={{ background: COLORS.s1 }} />
          S1
        </span>

        <span className="flex items-center gap-2" style={{ color: COLORS.s2 }}>
          <span className="h-3 w-3 rounded-sm" style={{ background: COLORS.s2 }} />
          S2
        </span>

        <span className="flex items-center gap-2" style={{ color: COLORS.s3 }}>
          <span className="h-3 w-3 rounded-sm" style={{ background: COLORS.s3 }} />
          S3
        </span>

      </div>
    </div>
  );
}