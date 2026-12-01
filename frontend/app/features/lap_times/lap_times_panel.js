"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRaceDataStore } from "../../component/race_data_store";
import { useReplayStore } from "../../component/replay_store";

const PALETTE = [
  "#168cff", "#00c99a", "#00e5d4", "#aeb6c2", "#ff1744",
  "#89939f", "#00b7ff", "#0787e8", "#526dff", "#f00036",
  "#c8d0d8", "#6297ff", "#ff3155", "#2b9cff", "#a0a7b0",
  "#ff8a00", "#a9a9a9", "#ff6d00", "#00d5b2", "#008f7a",
];

const MARGIN = { top: 18, right: 18, bottom: 42, left: 42 };
const Y_MIN = 0;
const Y_MAX = 140;

function getDriverColour(driver, index) {
  const colour = driver?.team_colour;

  if (
    typeof colour === "string" &&
    /^#?[0-9a-f]{6}$/i.test(colour)
  ) {
    return colour.startsWith("#") ? colour : `#${colour}`;
  }

  return PALETTE[index % PALETTE.length];
}

function formatLapTime(value) {
  return typeof value === "number" && Number.isFinite(value)
    ? value.toFixed(3)
    : "—";
}

// Smooth curves while preserving separate segments for missing laps.
function createSmoothPath(points) {
  if (!points.length) return "";

  if (points.length === 1) {
    return `M ${points[0].x} ${points[0].y}`;
  }

  let path = `M ${points[0].x} ${points[0].y}`;

  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];

    const tension = 0.16;

    const cp1x = p1.x + (p2.x - p0.x) * tension;
    const cp1y = p1.y + (p2.y - p0.y) * tension;

    const cp2x = p2.x - (p3.x - p1.x) * tension;
    const cp2y = p2.y - (p3.y - p1.y) * tension;

    path += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p2.x} ${p2.y}`;
  }

  return path;
}

export default function LapTimesPanel() {
  const data = useRaceDataStore((state) => state.data);
  const loading = useRaceDataStore((state) => state.loading);
  const error = useRaceDataStore((state) => state.error);

  // Existing shared replay clock. Read only.
  const replayStartTime = useReplayStore(
    (state) => state.startTime
  );

  const replayElapsedS = useReplayStore(
    (state) => state.replayElapsedS
  );

  const containerRef = useRef(null);

  const [size, setSize] = useState({
    width: 900,
    height: 520,
  });

  const [filter, setFilter] = useState("all");
  const [hover, setHover] = useState(null);

  const currentTimestamp =
    replayStartTime == null
      ? null
      : replayStartTime + replayElapsedS;

  // --------------------------------------------------
  // RESPONSIVE SIZE
  // --------------------------------------------------

  useEffect(() => {
    const element = containerRef.current;

    if (!element) return;

    const observer = new ResizeObserver(([entry]) => {
      setSize({
        width: Math.max(320, Math.floor(entry.contentRect.width)),
        height: Math.max(280, Math.floor(entry.contentRect.height)),
      });
    });

    observer.observe(element);

    return () => observer.disconnect();
  }, []);

  // --------------------------------------------------
  // DRIVER INFORMATION
  // --------------------------------------------------

  const driverInfo = useMemo(() => {
    return new Map(
      (data?.drivers || []).map((driver, index) => [
        driver.driver_code,
        {
          ...driver,
          colour: getDriverColour(driver, index),
        },
      ])
    );
  }, [data]);

  // --------------------------------------------------
  // COMPLETED LAP DATA ONLY
  // --------------------------------------------------

  const completedDrivers = useMemo(() => {
    if (
      currentTimestamp == null ||
      !data?.laps?.records ||
      !data?.timing?.timeline
    ) {
      return [];
    }

    const completedLapNumbers = {};

    for (const [driverCode, history] of Object.entries(
      data.timing.timeline
    )) {
      completedLapNumbers[driverCode] = new Set(
        (history || [])
          .filter(
            (lap) =>
              lap.lap_end != null &&
              lap.lap_end <= currentTimestamp
          )
          .map((lap) => Number(lap.lap_number))
      );
    }

    const grouped = new Map();

    for (const lap of data.laps.records) {
      const code = lap.driver_code;
      const lapNumber = Number(lap.lap_number);
      const lapTime = Number(lap.lap_time_seconds);

      if (
        !code ||
        !Number.isFinite(lapNumber) ||
        !Number.isFinite(lapTime)
      ) {
        continue;
      }

      // Do not show a lap until its recorded completion time.
      if (
        !completedLapNumbers[code]?.has(lapNumber)
      ) {
        continue;
      }

      if (!grouped.has(code)) {
        grouped.set(code, new Map());
      }

      grouped.get(code).set(lapNumber, lapTime);
    }

    return [...grouped.entries()]
      .map(([code, laps]) => ({
        code,
        colour:
          driverInfo.get(code)?.colour || PALETTE[0],
        laps,
      }))
      .sort((a, b) => a.code.localeCompare(b.code));
  }, [data, currentTimestamp, driverInfo]);

  // --------------------------------------------------
  // FILTERS
  // --------------------------------------------------

  const drivers = useMemo(() => {
    if (filter !== "top5") {
      return completedDrivers;
    }

    const classificationOrder = (data?.drivers || [])
      .map((driver) => driver.driver_code)
      .filter(Boolean);

    const topFive = new Set(
      classificationOrder.slice(0, 5)
    );

    return completedDrivers.filter((driver) =>
      topFive.has(driver.code)
    );
  }, [completedDrivers, data, filter]);

  // --------------------------------------------------
  // LAP RANGE
  // --------------------------------------------------

  const maxLap = useMemo(() => {
    let maximum = 1;

    for (const driver of drivers) {
      for (const lapNumber of driver.laps.keys()) {
        maximum = Math.max(maximum, lapNumber);
      }
    }

    return maximum;
  }, [drivers]);

  const hasCompletedLaps = drivers.some(
    (driver) => driver.laps.size > 0
  );

  // --------------------------------------------------
  // CHART DIMENSIONS
  // --------------------------------------------------

  const chartWidth = size.width;
  const chartHeight = size.height;

  const plotWidth = Math.max(
    1,
    chartWidth - MARGIN.left - MARGIN.right
  );

  const plotHeight = Math.max(
    1,
    chartHeight - MARGIN.top - MARGIN.bottom
  );

  const xForLap = (lap) =>
    MARGIN.left +
    ((lap - 1) / Math.max(1, maxLap - 1)) * plotWidth;

  const yForTime = (time) =>
    MARGIN.top +
    ((Y_MAX - time) / (Y_MAX - Y_MIN)) * plotHeight;

  // --------------------------------------------------
  // BUILD SMOOTH DRIVER PATHS
  // --------------------------------------------------

  const driverPaths = useMemo(() => {
    return drivers.map((driver) => {
      const segments = [];
      let currentSegment = [];

      for (let lap = 1; lap <= maxLap; lap++) {
        const value = driver.laps.get(lap);

        if (value == null) {
          if (currentSegment.length) {
            segments.push(currentSegment);
            currentSegment = [];
          }
          continue;
        }

        currentSegment.push({
          lap,
          x: xForLap(lap),
          y: yForTime(value),
        });
      }

      if (currentSegment.length) {
        segments.push(currentSegment);
      }

      return {
        ...driver,
        path: segments
          .map(createSmoothPath)
          .filter(Boolean)
          .join(" "),
      };
    });
  }, [drivers, maxLap, chartWidth, chartHeight]);

  // --------------------------------------------------
  // AXIS TICKS
  // --------------------------------------------------

  const yTicks = [0, 35, 70, 105, 140];

  const xTickStep = maxLap > 50 ? 2 : 1;
  const xTicks = [];

  for (let lap = 1; lap <= maxLap; lap += xTickStep) {
    xTicks.push(lap);
  }

  if (xTicks[xTicks.length - 1] !== maxLap) {
    xTicks.push(maxLap);
  }

  // --------------------------------------------------
  // HOVER
  // --------------------------------------------------

  function handlePointerMove(event) {
    if (!hasCompletedLaps) return;

    const rect = event.currentTarget.getBoundingClientRect();

    const localX = event.clientX - rect.left;
    const svgX = (localX / rect.width) * chartWidth;

    if (
      svgX < MARGIN.left ||
      svgX > MARGIN.left + plotWidth
    ) {
      setHover(null);
      return;
    }

    const fraction =
      (svgX - MARGIN.left) / plotWidth;

    const lap = Math.max(
      1,
      Math.min(
        maxLap,
        Math.round(
          1 + fraction * Math.max(1, maxLap - 1)
        )
      )
    );

    setHover({
      lap,
      x: xForLap(lap),
      left: Math.min(
        Math.max(8, localX + 14),
        Math.max(8, rect.width - 205)
      ),
    });
  }

  // Remove stale hover when replay seeks to a point
  // before the hovered lap was completed.
  useEffect(() => {
    if (!hover) return;

    if (hover.lap > maxLap || !hasCompletedLaps) {
      setHover(null);
    }
  }, [currentTimestamp, maxLap, hasCompletedLaps]);

  // --------------------------------------------------
  // STATES
  // --------------------------------------------------

  if (loading && !data) {
    return (
      <div className="flex h-full items-center justify-center font-mono text-xs text-gray-500">
        LOADING LAP DATA...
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
        LAP TIME DATA UNAVAILABLE.
      </div>
    );
  }

  // --------------------------------------------------
  // RENDER
  // --------------------------------------------------

  return (
    <div className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-[#080808]">

      {/* FILTER BUTTONS */}

      <div className="flex shrink-0 items-center gap-2 border-b border-[#242424] px-1 pb-2">

        <button
          onClick={() => {
            setFilter("all");
            setHover(null);
          }}
          className={`rounded-md px-3 py-1.5 font-mono text-[9px] transition-all duration-200 ${
            filter === "all"
              ? "bg-[#ed0038] text-white"
              : "bg-[#191919] text-gray-400 hover:bg-[#292929] hover:text-white"
          }`}
        >
          ALL DRIVERS
        </button>

        <button
          onClick={() => {
            setFilter("top5");
            setHover(null);
          }}
          className={`rounded-md px-3 py-1.5 font-mono text-[9px] transition-all duration-200 ${
            filter === "top5"
              ? "bg-[#ed0038] text-white"
              : "bg-[#191919] text-gray-400 hover:bg-[#292929] hover:text-white"
          }`}
        >
          TOP 5
        </button>

        <button
          disabled
          title="Our Driver filter is not connected yet."
          className="cursor-not-allowed rounded-md bg-[#191919] px-3 py-1.5 font-mono text-[9px] text-gray-600"
        >
          OUR DRIVER
        </button>

      </div>

      {/* CHART AREA */}

      <div
        ref={containerRef}
        className="relative min-h-0 flex-1 overflow-hidden pt-1"
      >
        <svg
          viewBox={`0 0 ${chartWidth} ${chartHeight}`}
          preserveAspectRatio="none"
          className="h-full w-full"
          onMouseMove={handlePointerMove}
          onMouseLeave={() => setHover(null)}
        >

          {/* Y GRID */}

          {yTicks.map((tick) => {
            const y = yForTime(tick);

            return (
              <g key={`y-${tick}`}>
                <line
                  x1={MARGIN.left}
                  x2={chartWidth - MARGIN.right}
                  y1={y}
                  y2={y}
                  stroke="#292929"
                  strokeDasharray="2 5"
                />

                <text
                  x={MARGIN.left - 7}
                  y={y + 3}
                  textAnchor="end"
                  fill="#858b94"
                  fontSize="10"
                  fontFamily="monospace"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {/* X GRID */}

          {xTicks.map((tick) => {
            const x = xForLap(tick);

            return (
              <g key={`x-${tick}`}>
                <line
                  x1={x}
                  x2={x}
                  y1={MARGIN.top}
                  y2={chartHeight - MARGIN.bottom}
                  stroke="#202020"
                  strokeDasharray="2 5"
                />

                <text
                  x={x}
                  y={chartHeight - MARGIN.bottom + 16}
                  textAnchor="middle"
                  fill="#858b94"
                  fontSize="9"
                  fontFamily="monospace"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {/* AXES */}

          <line
            x1={MARGIN.left}
            x2={MARGIN.left}
            y1={MARGIN.top}
            y2={chartHeight - MARGIN.bottom}
            stroke="#858585"
          />

          <line
            x1={MARGIN.left}
            x2={chartWidth - MARGIN.right}
            y1={chartHeight - MARGIN.bottom}
            y2={chartHeight - MARGIN.bottom}
            stroke="#858585"
          />

          {/* SMOOTH DRIVER LINES */}

          {driverPaths.map((driver) => (
            <path
              key={driver.code}
              d={driver.path}
              fill="none"
              stroke={driver.colour}
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.92"
              style={{
                transition:
                  "opacity 180ms ease, stroke-width 180ms ease",
              }}
            />
          ))}

          {/* HOVER CURSOR */}

          {hover && hasCompletedLaps && (
            <>
              <line
                x1={hover.x}
                x2={hover.x}
                y1={MARGIN.top}
                y2={chartHeight - MARGIN.bottom}
                stroke="#dedede"
                strokeWidth="1"
                opacity="0.85"
              />

              {driverPaths.map((driver) => {
                const value = driver.laps.get(hover.lap);

                if (value == null) return null;

                return (
                  <circle
                    key={`point-${driver.code}`}
                    cx={hover.x}
                    cy={yForTime(value)}
                    r="3.4"
                    fill={driver.colour}
                    stroke="#f4f4f4"
                    strokeWidth="1"
                  />
                );
              })}
            </>
          )}

          {/* X LABEL */}

          <text
            x={MARGIN.left + plotWidth / 2}
            y={chartHeight - 5}
            textAnchor="middle"
            fill="#858b94"
            fontSize="10"
            fontFamily="monospace"
          >
            LAP
          </text>

        </svg>

        {/* BEFORE FIRST COMPLETED LAP */}

        {!hasCompletedLaps && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="rounded-xl border border-[#292929] bg-[#111111]/90 px-5 py-3 text-center shadow-lg">
              <div className="font-mono text-[10px] tracking-[0.18em] text-gray-500">
                RACE REPLAY
              </div>
              <div className="mt-1 font-mono text-xs text-gray-300">
                WAITING FOR FIRST COMPLETED LAP
              </div>
            </div>
          </div>
        )}

        {/* COMPACT TOOLTIP - NO INTERNAL SCROLLBAR */}

        {hover && hasCompletedLaps && (
          <div
            className="pointer-events-none absolute top-3 z-10 w-[190px] rounded-xl border border-[#343434] bg-[#171717]/95 px-3 py-2.5 shadow-2xl backdrop-blur-sm"
            style={{ left: `${hover.left}px` }}
          >
            <div className="mb-2 border-b border-[#303030] pb-1.5 font-mono text-[10px] text-gray-400">
              LAP {hover.lap}
            </div>

            <div className="grid grid-cols-2 gap-x-3 gap-y-1">
              {driverPaths.map((driver) => {
                const value = driver.laps.get(hover.lap);

                if (value == null) return null;

                return (
                  <div
                    key={`tooltip-${driver.code}`}
                    className="flex min-w-0 items-center justify-between gap-1 font-mono text-[9px]"
                    style={{ color: driver.colour }}
                  >
                    <span>{driver.code}</span>
                    <span className="tabular-nums">
                      {formatLapTime(value)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* DRIVER LEGEND */}

      <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-t border-[#202020] px-1 py-2">
        {driverPaths.map((driver) => (
          <div
            key={`legend-${driver.code}`}
            className="flex items-center gap-1 font-mono text-[9px]"
            style={{ color: driver.colour }}
          >
            <span
              className="inline-block h-[2px] w-3 rounded-full"
              style={{ backgroundColor: driver.colour }}
            />
            {driver.code}
          </div>
        ))}
      </div>

    </div>
  );
}