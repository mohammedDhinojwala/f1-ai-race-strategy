"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRaceDataStore } from "../../component/race_data_store";
import { useReplayStore } from "../../component/replay_store";

const DRIVER_COLOURS = ["#00b9ef", "#f2d335", "#ffffff"];
const MARKERS = ["circle", "diamond", "square"];

function readNumber(record, keys) {
  for (const key of keys) {
    const value = Number(record?.[key]);

    if (record?.[key] != null && Number.isFinite(value)) {
      return value;
    }
  }

  return null;
}

function readText(record, keys) {
  for (const key of keys) {
    const value = record?.[key];

    if (value != null && String(value).trim()) {
      return String(value).toUpperCase();
    }
  }

  return "";
}

function getDriverCode(driver) {
  return (
    driver?.driver_code ||
    driver?.code ||
    driver?.abbreviation ||
    ""
  );
}

function formatTime(value) {
  return Number.isFinite(value) ? value.toFixed(3) : "—";
}

function Marker({ type, x, y, colour, size = 4.5 }) {
  if (type === "diamond") {
    return (
      <polygon
        points={`${x},${y - size} ${x + size},${y} ${x},${y + size} ${x - size},${y}`}
        fill={colour}
      />
    );
  }

  if (type === "square") {
    return (
      <rect
        x={x - size}
        y={y - size}
        width={size * 2}
        height={size * 2}
        rx="1"
        fill={colour}
      />
    );
  }

  return <circle cx={x} cy={y} r={size} fill={colour} />;
}

export default function TyreDegradationPanel() {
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
    height: 440,
  });

  const [selectedDrivers, setSelectedDrivers] = useState([
    "",
    "",
    "",
  ]);

  const [hover, setHover] = useState(null);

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
  // AVAILABLE DRIVERS
  // --------------------------------------------------

  const availableDrivers = useMemo(() => {
    return (data?.drivers || [])
      .map(getDriverCode)
      .filter(Boolean);
  }, [data]);

  // Keep selections valid when a new race loads.
  useEffect(() => {
    if (!availableDrivers.length) return;

    setSelectedDrivers((previous) => {
      const next = [...previous];

      for (let i = 0; i < 3; i++) {
        if (!next[i] || !availableDrivers.includes(next[i])) {
          next[i] = availableDrivers[i] || "";
        }
      }

      return next;
    });
  }, [availableDrivers]);

  // --------------------------------------------------
  // COMPLETED LAP TIMESTAMPS
  // --------------------------------------------------

  const completedLaps = useMemo(() => {
    const result = new Map();

    if (currentTimestamp == null) return result;

    for (const [driverCode, history] of Object.entries(
      data?.timing?.timeline || {}
    )) {
      const completed = new Set(
        (history || [])
          .filter(
            (lap) =>
              lap.lap_end != null &&
              lap.lap_end <= currentTimestamp
          )
          .map((lap) => Number(lap.lap_number))
      );

      result.set(driverCode, completed);
    }

    return result;
  }, [data, currentTimestamp]);

  // --------------------------------------------------
  // PREPARE TYRE DATA
  // --------------------------------------------------

  const tyreData = useMemo(() => {
    const records = data?.laps?.records || [];

    const grouped = new Map();

    for (const record of records) {
      const code = readText(record, ["driver_code", "Driver"]);
      const lapNumber = readNumber(record, ["lap_number", "LapNumber"]);

      const lapTime = readNumber(record, [
        "lap_time_seconds",
        "LapTimeSeconds",
        "lap_time",
      ]);

      const tyreAge = readNumber(record, [
        "tyre_age",
        "tyre_life",
        "TyreLife",
        "tyre_life_laps",
      ]);

      const compound = readText(record, [
        "tyre_compound",
        "compound",
        "Compound",
        ]);

      if (
        !code ||
        lapNumber == null ||
        lapTime == null ||
        tyreAge == null ||
        !compound
      ) {
        continue;
      }

      // Do not display laps that have not finished yet.
      const driverCompletedLaps = completedLaps.get(code);

      if (
        currentTimestamp != null &&
        (!driverCompletedLaps ||
          !driverCompletedLaps.has(lapNumber))
      ) {
        continue;
      }

      if (!grouped.has(code)) {
        grouped.set(code, []);
      }

      grouped.get(code).push({
        driver: code,
        lap: lapNumber,
        lapTime,
        tyreAge,
        compound,
      });
    }

    return grouped;
  }, [data, completedLaps, currentTimestamp]);

  // --------------------------------------------------
  // SELECTED DRIVER SERIES
  // --------------------------------------------------

  const series = useMemo(() => {
    return selectedDrivers.map((code, index) => ({
      code,
      colour: DRIVER_COLOURS[index],
      marker: MARKERS[index],
      points: code ? tyreData.get(code) || [] : [],
    }));
  }, [selectedDrivers, tyreData]);

  // --------------------------------------------------
  // CHART SCALE
  // --------------------------------------------------

  const allPoints = series.flatMap((item) => item.points);

  const maxAge = Math.max(
    5,
    ...allPoints.map((point) => point.tyreAge)
  );

  const minTime = allPoints.length
    ? Math.min(0, ...allPoints.map((point) => point.lapTime))
    : 0;

  const maxTime = allPoints.length
    ? Math.max(5, ...allPoints.map((point) => point.lapTime))
    : 45;

  const yMin = Math.floor(minTime / 5) * 5;
  const yMax = Math.ceil(maxTime / 5) * 5;

  const margin = {
    top: 18,
    right: 18,
    bottom: 42,
    left: 48,
  };

  const plotWidth = Math.max(
    1,
    size.width - margin.left - margin.right
  );

  const plotHeight = Math.max(
    1,
    size.height - margin.top - margin.bottom
  );

  const xForAge = (age) =>
    margin.left + (age / maxAge) * plotWidth;

  const yForTime = (time) =>
    margin.top +
    ((yMax - time) / Math.max(1, yMax - yMin)) * plotHeight;

  const yStep = Math.max(
    1,
    Math.ceil((yMax - yMin) / 5)
  );

  const yTicks = [];

  for (let value = yMin; value <= yMax; value += yStep) {
    yTicks.push(value);
  }

  // --------------------------------------------------
  // HOVER
  // --------------------------------------------------

  function handlePointerMove(event) {
    const rect = event.currentTarget.getBoundingClientRect();

    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;

    let nearest = null;
    let nearestDistance = 11;

    for (const item of series) {
      for (const point of item.points) {
        const px = xForAge(point.tyreAge);
        const py = yForTime(point.lapTime);

        const distance = Math.hypot(
          px - (x / rect.width) * size.width,
          py - (y / rect.height) * size.height
        );

        if (distance < nearestDistance) {
          nearestDistance = distance;
          nearest = {
            ...point,
            colour: item.colour,
            marker: item.marker,
            x: px,
            y: py,
          };
        }
      }
    }

    setHover(nearest);
  }

  // --------------------------------------------------
  // STATES
  // --------------------------------------------------

  if (loading && !data) {
    return (
      <div className="flex h-full items-center justify-center font-mono text-xs text-gray-500">
        LOADING TYRE DATA...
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
        TYRE DATA UNAVAILABLE.
      </div>
    );
  }

  // --------------------------------------------------
  // RENDER
  // --------------------------------------------------

  return (
    <div className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-[#080808]">

      {/* DRIVER SELECTORS */}

      <div className="flex shrink-0 flex-wrap items-center gap-3 border-b border-[#242424] px-2 pb-3">

        {selectedDrivers.map((code, index) => (
          <div
            key={`driver-select-${index}`}
            className="flex items-center gap-2"
          >
            <span className="font-mono text-[10px] text-gray-500">
              DRIVER {index + 1}
            </span>

            <select
              value={code}
              onChange={(event) => {
                const next = [...selectedDrivers];
                next[index] = event.target.value;
                setSelectedDrivers(next);
                setHover(null);
              }}
              className="rounded-lg border border-[#333] bg-[#171717] px-3 py-2 font-mono text-xs text-white outline-none transition-colors hover:border-gray-500 focus:border-[#ed0038]"
            >
              {availableDrivers.map((driver) => (
                <option key={driver} value={driver}>
                  {driver}
                </option>
              ))}
            </select>
          </div>
        ))}

      </div>

      {/* CHART */}

      <div
        ref={containerRef}
        className="relative min-h-0 flex-1 overflow-hidden pt-2"
      >
        <svg
          viewBox={`0 0 ${size.width} ${size.height}`}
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
                  x1={margin.left}
                  x2={size.width - margin.right}
                  y1={y}
                  y2={y}
                  stroke="#292929"
                  strokeDasharray="2 5"
                />

                <text
                  x={margin.left - 7}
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

          {Array.from(
            { length: Math.ceil(maxAge) + 1 },
            (_, index) => index
          ).map((age) => {
            const x = xForAge(age);

            return (
              <g key={`x-${age}`}>
                <line
                  x1={x}
                  x2={x}
                  y1={margin.top}
                  y2={size.height - margin.bottom}
                  stroke="#202020"
                  strokeDasharray="2 5"
                />

                <text
                  x={x}
                  y={size.height - margin.bottom + 16}
                  textAnchor="middle"
                  fill="#858b94"
                  fontSize="9"
                  fontFamily="monospace"
                >
                  {age}
                </text>
              </g>
            );
          })}

          {/* AXES */}

          <line
            x1={margin.left}
            x2={margin.left}
            y1={margin.top}
            y2={size.height - margin.bottom}
            stroke="#858585"
          />

          <line
            x1={margin.left}
            x2={size.width - margin.right}
            y1={size.height - margin.bottom}
            y2={size.height - margin.bottom}
            stroke="#858585"
          />

          {/* SCATTER POINTS */}

          {series.map((item) =>
            item.points.map((point, pointIndex) => (
              <Marker
                key={`${item.code}-${point.lap}-${pointIndex}`}
                type={item.marker}
                x={xForAge(point.tyreAge)}
                y={yForTime(point.lapTime)}
                colour={item.colour}
                size={2.8}
              />
            ))
          )}

          {/* HOVER INDICATOR */}

          {hover && (
            <g>
              <line
                x1={hover.x}
                x2={hover.x}
                y1={margin.top}
                y2={size.height - margin.bottom}
                stroke="#d5d5d5"
                strokeDasharray="3 4"
              />

              <circle
                cx={hover.x}
                cy={hover.y}
                r="4.5"
                fill="#080808"
                stroke={hover.colour}
                strokeWidth="1.5"
                />
            </g>
          )}

          {/* AXIS LABELS */}

          <text
            x={margin.left + plotWidth / 2}
            y={size.height - 5}
            textAnchor="middle"
            fill="#858b94"
            fontSize="10"
            fontFamily="monospace"
          >
            TYRE AGE (LAPS)
          </text>

          <text
            transform={`translate(14 ${margin.top + plotHeight / 2}) rotate(-90)`}
            textAnchor="middle"
            fill="#858b94"
            fontSize="10"
            fontFamily="monospace"
          >
            LAP TIME (s)
          </text>

        </svg>

        {/* HOVER TOOLTIP */}

        {hover && (
  <div
    className="pointer-events-none absolute z-10 w-[155px] rounded-xl border border-white/10 bg-[#151515]/95 px-3 py-2 shadow-xl backdrop-blur-md transition-all duration-100"
    style={{
      left: `${Math.min(
        Math.max(8, hover.x + 14),
        size.width - 165
      )}px`,
      top: `${Math.min(
        Math.max(8, hover.y - 45),
        size.height - 105
      )}px`,
    }}
  >
    <div
      className="mb-2 border-b border-white/10 pb-1.5 font-mono text-[10px] tracking-wider"
      style={{ color: hover.colour }}
    >
      {hover.driver} / LAP {hover.lap}
    </div>

    <div className="space-y-1.5 font-mono text-[10px]">
      <div className="flex justify-between gap-3">
        <span className="text-gray-500">TYRE AGE</span>
        <span className="text-gray-200">
          {hover.tyreAge} LAPS
        </span>
      </div>

      <div className="flex justify-between gap-3">
        <span className="text-gray-500">LAP TIME</span>
        <span className="text-gray-200">
          {formatTime(hover.lapTime)}s
        </span>
      </div>

      <div className="flex justify-between gap-3">
        <span className="text-gray-500">COMPOUND</span>
        <span className="text-gray-200">
          {hover.compound}
        </span>
      </div>
    </div>
  </div>
)}

      </div>

      {/* LEGEND */}

      <div className="flex shrink-0 flex-wrap items-center justify-center gap-x-4 gap-y-2 border-t border-[#202020] px-2 py-3">

        {series.map((item) => (
          <div
            key={`legend-${item.code}-${item.marker}`}
            className="flex items-center gap-2 font-mono text-[10px]"
            style={{ color: item.colour }}
          >
            <span>
              {item.marker === "diamond"
                ? "◆"
                : item.marker === "square"
                  ? "■"
                  : "●"}
            </span>

            {item.code}
          </div>
        ))}

      </div>

    </div>
  );
}