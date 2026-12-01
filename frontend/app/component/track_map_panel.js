
"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useReplayStore } from "./replay_store";
import { useRaceDataStore } from "./race_data_store";

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000"
).replace(/\/$/, "");

const VIEW_WIDTH = 1000;
const VIEW_HEIGHT = 650;
const PADDING = 85;

const SECTOR_COLORS = {
  1: "#B66CFF",
  2: "#35D9F2",
  3: "#FF5268",
};

// --------------------------------------------------
// CIRCUIT PATH
// --------------------------------------------------

function createOpenPath(points) {
  if (points.length < 2) return "";

  let path = `M ${points[0].x} ${points[0].y}`;

  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];

    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;

    path += ` C ${c1x} ${c1y}, ${c2x} ${c2y}, ${p2.x} ${p2.y}`;
  }

  return path;
}

// --------------------------------------------------
// SHARED COORDINATE TRANSFORM
// --------------------------------------------------

function createCoordinateTransform(data) {
  if (
    !Array.isArray(data?.x) ||
    !Array.isArray(data?.y) ||
    data.x.length !== data.y.length
  ) {
    return null;
  }

  const rawPoints = data.x
    .map((x, index) => ({
      x: Number(x),
      y: Number(data.y[index]),
      sector: Number(data.sectors?.[index]),
    }))
    .filter(
      (point) =>
        Number.isFinite(point.x) &&
        Number.isFinite(point.y)
    );

  if (rawPoints.length < 20) return null;

  const minX = Math.min(...rawPoints.map((p) => p.x));
  const maxX = Math.max(...rawPoints.map((p) => p.x));
  const minY = Math.min(...rawPoints.map((p) => p.y));
  const maxY = Math.max(...rawPoints.map((p) => p.y));

  const dataWidth = maxX - minX;
  const dataHeight = maxY - minY;

  if (dataWidth === 0 || dataHeight === 0) return null;

  const scale = Math.min(
    (VIEW_WIDTH - PADDING * 2) / dataWidth,
    (VIEW_HEIGHT - PADDING * 2) / dataHeight
  );

  const renderedWidth = dataWidth * scale;
  const renderedHeight = dataHeight * scale;

  const offsetX = (VIEW_WIDTH - renderedWidth) / 2;
  const offsetY = (VIEW_HEIGHT - renderedHeight) / 2;

  function project(x, y) {
    return {
      x: offsetX + (Number(x) - minX) * scale,
      y: VIEW_HEIGHT - offsetY - (Number(y) - minY) * scale,
    };
  }

  return {
    project,
    rawPoints,
  };
}

// --------------------------------------------------
// CIRCUIT GEOMETRY
// --------------------------------------------------

function buildCircuitGeometry(data) {
  const transform = createCoordinateTransform(data);

  if (!transform) return null;

  const points = transform.rawPoints.map((point) => ({
    ...transform.project(point.x, point.y),
    sector: point.sector,
  }));

  const fullPath = createOpenPath(points);

  const sectorSegments = {
    1: [],
    2: [],
    3: [],
  };

  points.forEach((point) => {
    if (sectorSegments[point.sector]) {
      sectorSegments[point.sector].push(point);
    }
  });

  const sectorPaths = Object.entries(sectorSegments).map(
    ([sector, sectorPoints]) => ({
      sector: Number(sector),
      path: createOpenPath(sectorPoints),
      points: sectorPoints,
    })
  );

  const start = points[0];
  const next = points[1];

  const dx = next.x - start.x;
  const dy = next.y - start.y;
  const length = Math.hypot(dx, dy) || 1;

  const normalX = -dy / length;
  const normalY = dx / length;

  const startFinish = {
    x1: start.x - normalX * 20,
    y1: start.y - normalY * 20,
    x2: start.x + normalX * 20,
    y2: start.y + normalY * 20,
  };

  const sectorLabels = sectorPaths
    .filter((segment) => segment.points.length > 0)
    .map((segment) => {
      const middle =
        segment.points[
          Math.floor(segment.points.length / 2)
        ];

      return {
        sector: segment.sector,
        x: middle.x,
        y: middle.y,
      };
    });

  return {
    fullPath,
    sectorPaths,
    sectorLabels,
    startFinish,
    pointCount: points.length,
    project: transform.project,
  };
}

// --------------------------------------------------
// DRIVER POSITION INTERPOLATION
// --------------------------------------------------

function getDriverPositionAtTime(samples, timestamp) {
  if (
    !Array.isArray(samples) ||
    samples.length === 0 ||
    timestamp == null
  ) {
    return null;
  }

  if (
    timestamp < samples[0][0] ||
    timestamp > samples[samples.length - 1][0]
  ) {
    return null;
  }

  let low = 0;
  let high = samples.length - 1;

  while (low <= high) {
    const mid = Math.floor((low + high) / 2);

    if (samples[mid][0] < timestamp) {
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  const next = samples[low];
  const previous = samples[low - 1];

  if (!previous) {
    return {
      x: next[1],
      y: next[2],
      speed: next[3],
    };
  }

  if (!next) {
    return {
      x: previous[1],
      y: previous[2],
      speed: previous[3],
    };
  }

  const duration = next[0] - previous[0];

  const ratio =
    duration > 0
      ? (timestamp - previous[0]) / duration
      : 0;

  return {
    x: previous[1] + (next[1] - previous[1]) * ratio,
    y: previous[2] + (next[2] - previous[2]) * ratio,
    speed: previous[3],
  };
}

function formatReplayTime(seconds) {
  const totalMilliseconds = Math.floor(seconds * 1000);
  const minutes = Math.floor(totalMilliseconds / 60000);
  const remainingSeconds = Math.floor(
    (totalMilliseconds % 60000) / 1000
  );
  const milliseconds = totalMilliseconds % 1000;

  return `${String(minutes).padStart(2, "0")}:${String(
    remainingSeconds
  ).padStart(2, "0")}.${String(milliseconds).padStart(3, "0")}`;
}

// --------------------------------------------------
// MAIN COMPONENT
// --------------------------------------------------

export default function TrackMapPanel() {
  const searchParams = useSearchParams();

  const year = Number(searchParams.get("year"));
  const roundNumber = Number(searchParams.get("round"));

  const raceName =
    searchParams.get("race") || "SELECTED RACE";

  // Read shared race data.
  const circuitData = useRaceDataStore(
    (state) => state.data?.track ?? null
  );

  const loading = useRaceDataStore(
    (state) => state.loading
  );

  const error = useRaceDataStore(
    (state) => state.error
  );

  const replayLoading = loading;
  const replayError = error;

  // Shared Zustand replay state.
  const replayDrivers = useReplayStore((state) => state.drivers);
  const positionSamples = useReplayStore((state) => state.positionSamples);
  const replayStartTime = useReplayStore((state) => state.startTime);
  const replayDuration = useReplayStore((state) => state.duration);
  const replayElapsedS = useReplayStore((state) => state.replayElapsedS);
  const isPlaying = useReplayStore((state) => state.isPlaying);
  const playbackSpeed = useReplayStore((state) => state.playbackSpeed);

  // const loadReplay = useReplayStore((state) => state.loadReplay);
  const play = useReplayStore((state) => state.play);
  const pause = useReplayStore((state) => state.pause);
  const seek = useReplayStore((state) => state.seek);
  const setPlaybackSpeed = useReplayStore(
    (state) => state.setPlaybackSpeed
  );

//   // --------------------------------------------------
// // FETCH ALL RACE DATA THROUGH ONE ENDPOINT
// // --------------------------------------------------


// useEffect(() => {
//   const controller = new AbortController();

//   async function loadRaceData() {
//     console.log("TRACK MAP EFFECT STARTED");

//     console.log("RACE PARAMETERS:", {
//       year,
//       roundNumber,
//     });

//     setCircuitData(null);
//     setError("");
//     setReplayError("");

//     if (
//       !Number.isInteger(year) ||
//       !Number.isInteger(roundNumber) ||
//       year < 1950 ||
//       roundNumber < 1
//     ) {
//       setError("Selected race year or round is missing.");
//       setLoading(false);
//       setReplayLoading(false);
//       return;
//     }

//     setLoading(true);
//     setReplayLoading(true);

//     try {
//       // STEP 1: Request race data from FastF1.
//       console.log("FETCHING FASTF1 RACE DATA...");

//       const response = await fetch(
//         `${API_URL}/api/race-data/${year}/${roundNumber}`,
//         {
//           signal: controller.signal,
//           cache: "no-store",
//         }
//       );

//       // STEP 2: Check whether the request succeeded.
//       if (!response.ok) {
//         throw new Error(
//           `Race data API returned ${response.status}`
//         );
//       }

//       // STEP 3: Convert the response into usable data.
//       const data = await response.json();

//       console.log("FASTF1 DATA RECEIVED:", data);

//       // STEP 4: Check that track and replay data exist.
//       if (!data.available || !data.track || !data.replay) {
//         throw new Error("Race data response is incomplete.");
//       }

//       // STEP 5: Send track information to the map.
//       setCircuitData(data.track);

//       // STEP 6: Send driver coordinates to Zustand.
//       loadReplay(data.replay);

//       console.log("TRACK AND REPLAY DATA LOADED SUCCESSFULLY");

//     } catch (err) {
//       if (err.name !== "AbortError") {
//         console.error("FASTF1 LOADING ERROR:", err);

//         setError(err.message || "Unable to load race data.");
//         setReplayError(err.message || "Unable to load replay data.");
//       }
//     } finally {
//       if (!controller.signal.aborted) {
//         setLoading(false);
//         setReplayLoading(false);
//       }
//     }
//   }

//   loadRaceData();

//   return () => controller.abort();

// }, [year, roundNumber, loadReplay]);


  // --------------------------------------------------
  // BUILD CIRCUIT GEOMETRY
  // --------------------------------------------------

  const geometry = useMemo(
    () => buildCircuitGeometry(circuitData),
    [circuitData]
  );

  // --------------------------------------------------
  // CALCULATE DRIVER POSITIONS
  // --------------------------------------------------

  const driverMarkers = useMemo(() => {
    if (
      !geometry ||
      !replayDrivers.length ||
      !positionSamples ||
      replayStartTime == null
    ) {
      return [];
    }

    const currentTimestamp = replayStartTime + replayElapsedS;

    return replayDrivers
      .map((driver) => {
        const samples = positionSamples[driver.driver_code];

        const position = getDriverPositionAtTime(
          samples,
          currentTimestamp
        );

        if (!position) return null;

        const marker = geometry.project(position.x, position.y);

        if (
          !Number.isFinite(marker.x) ||
          !Number.isFinite(marker.y)
        ) {
          return null;
        }

        return {
          ...driver,
          x: marker.x,
          y: marker.y,
          speed: position.speed,
          color: driver.team_colour || "#FFFFFF",
        };
      })
      .filter(Boolean);
  }, [
    geometry,
    replayDrivers,
    positionSamples,
    replayStartTime,
    replayElapsedS,
  ]);

  // --------------------------------------------------
  // LOADING STATE
  // --------------------------------------------------

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center bg-[#080808] font-mono text-xs tracking-widest text-gray-500">
        LOADING {raceName.toUpperCase()} CIRCUIT...
      </div>
    );
  }

  // --------------------------------------------------
  // CIRCUIT ERROR
  // --------------------------------------------------

  if (error) {
    return (
      <div className="flex h-full items-center justify-center bg-[#080808] p-4 font-mono text-xs text-red-400">
        TRACK MAP ERROR: {error}
      </div>
    );
  }

  if (!geometry) {
    return (
      <div className="flex h-full items-center justify-center bg-[#080808] p-4 font-mono text-xs text-yellow-500">
        NO USABLE CIRCUIT GEOMETRY
      </div>
    );
  }

  // --------------------------------------------------
  // MAIN TRACK MAP
  // --------------------------------------------------

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#080808]">

      {/* HEADER */}
      <div className="flex shrink-0 items-center justify-between border-b border-[#202020] px-4 py-3 font-mono">
        <div>
          <div className="text-[10px] tracking-[0.2em] text-gray-500">
            CIRCUIT TELEMETRY
          </div>

          <div className="mt-1 text-xs font-semibold tracking-wider text-gray-200">
            {raceName.toUpperCase()}
          </div>
        </div>

        <div className="text-right">
          <div className="text-xs text-gray-300">
            {year} · ROUND {roundNumber}
          </div>

          <div className="mt-1 text-[9px] text-gray-600">
            FASTEST LAP · DRIVER {circuitData.driver_number}
          </div>

          <div className="mt-1 text-[9px] text-gray-400">
            {replayLoading
              ? "LOADING DRIVERS..."
              : replayError
                ? "REPLAY DATA UNAVAILABLE"
                : `${driverMarkers.length} / ${replayDrivers.length} DRIVERS ON TRACK`}
          </div>
        </div>
      </div>

      {/* CIRCUIT */}
      <div className="relative min-h-0 flex-1">
        <svg
          viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
          className="h-full w-full"
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label={`${raceName} circuit map with driver positions`}
        >
          <defs>
            <filter
              id="track-glow"
              x="-40%"
              y="-40%"
              width="180%"
              height="180%"
            >
              <feGaussianBlur stdDeviation="10" />
            </filter>

            <filter
              id="sector-glow"
              x="-40%"
              y="-40%"
              width="180%"
              height="180%"
            >
              <feGaussianBlur stdDeviation="5" />
            </filter>
          </defs>

          {/* BACKGROUND TRACK GLOW */}
          <path
            d={geometry.fullPath}
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="32"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0.09"
            filter="url(#track-glow)"
          />

          {/* DARK TRACK BASE */}
          <path
            d={geometry.fullPath}
            fill="none"
            stroke="#292929"
            strokeWidth="23"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* TRACK INNER SURFACE */}
          <path
            d={geometry.fullPath}
            fill="none"
            stroke="#555555"
            strokeWidth="13"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* SECTOR GLOW */}
          {geometry.sectorPaths.map((segment) => (
            <path
              key={`glow-${segment.sector}`}
              d={segment.path}
              fill="none"
              stroke={SECTOR_COLORS[segment.sector]}
              strokeWidth="15"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.55"
              filter="url(#sector-glow)"
            />
          ))}

          {/* SECTOR COLOURS */}
          {geometry.sectorPaths.map((segment) => (
            <path
              key={`sector-${segment.sector}`}
              d={segment.path}
              fill="none"
              stroke={SECTOR_COLORS[segment.sector]}
              strokeWidth="8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}

          {/* SECTOR LABELS */}
          {geometry.sectorLabels.map((label) => (
            <g key={`label-${label.sector}`}>
              <circle
                cx={label.x}
                cy={label.y}
                r="13"
                fill="#080808"
                stroke={SECTOR_COLORS[label.sector]}
                strokeWidth="1.5"
              />

              <text
                x={label.x}
                y={label.y + 3.5}
                fill={SECTOR_COLORS[label.sector]}
                fontSize="10"
                fontWeight="700"
                textAnchor="middle"
                fontFamily="monospace"
              >
                S{label.sector}
              </text>
            </g>
          ))}

          {/* DRIVER GPS POSITIONS */}
          {driverMarkers.map((driver) => (
            <g
              key={driver.driver_number}
              transform={`translate(${driver.x}, ${driver.y})`}
            >
              <circle
                r="12"
                fill={driver.color}
                opacity="0.2"
              />

              <circle
                r="7"
                fill={driver.color}
                stroke="#FFFFFF"
                strokeWidth="1.5"
              />

              <text
                x="0"
                y="3"
                textAnchor="middle"
                fontSize="7"
                fontWeight="bold"
                fill="#080808"
              >
                {driver.driver_number}
              </text>
            </g>
          ))}

          {/* START / FINISH LINE */}
          <line
            x1={geometry.startFinish.x1}
            y1={geometry.startFinish.y1}
            x2={geometry.startFinish.x2}
            y2={geometry.startFinish.y2}
            stroke="#FFFFFF"
            strokeWidth="5"
          />

          <circle
            cx={
              (geometry.startFinish.x1 +
                geometry.startFinish.x2) / 2
            }
            cy={
              (geometry.startFinish.y1 +
                geometry.startFinish.y2) / 2
            }
            r="6"
            fill="#FFFFFF"
            stroke="#080808"
            strokeWidth="2"
          />
        </svg>
      </div>

      {/* SECTOR LEGEND */}
      <div className="flex shrink-0 flex-wrap items-center justify-center gap-5 border-t border-[#202020] px-3 py-3 font-mono">
        {[1, 2, 3].map((sector) => (
          <div
            key={sector}
            className="flex items-center gap-2"
          >
            <span
              className="h-2 w-5 rounded-full"
              style={{
                backgroundColor: SECTOR_COLORS[sector],
                boxShadow: `0 0 8px ${SECTOR_COLORS[sector]}`,
              }}
            />

            <span className="text-[9px] tracking-wider text-gray-400">
              SECTOR {sector}
            </span>
          </div>
        ))}
      </div>

      {/* REPLAY CONTROLS */}
      <div className="shrink-0 border-t border-[#202020] bg-[#0b0b0b] px-4 py-3 font-mono">
        <div className="flex items-center gap-3">
          <button
            onClick={isPlaying ? pause : play}
            disabled={replayLoading || replayDuration <= 0}
            className="rounded border border-[#333] bg-[#171717] px-4 py-2 text-[10px] font-bold tracking-widest text-white transition hover:border-[#B66CFF] disabled:opacity-40"
          >
            {isPlaying ? "PAUSE" : "PLAY"}
          </button>

          <span className="min-w-[105px] text-[11px] tabular-nums text-gray-300">
            {formatReplayTime(replayElapsedS)}
            <span className="text-gray-600">
              {" / "}
              {formatReplayTime(replayDuration)}
            </span>
          </span>

          <input
            type="range"
            min="0"
            max={replayDuration || 0}
            step="0.05"
            value={Math.min(replayElapsedS, replayDuration)}
            onChange={(event) => seek(Number(event.target.value))}
            disabled={replayDuration <= 0}
            className="min-w-0 flex-1 cursor-pointer accent-purple-500"
          />

          <div className="flex items-center gap-1">
            {[1, 2, 4, 8].map((speed) => (
              <button
                key={speed}
                onClick={() => setPlaybackSpeed(speed)}
                className={`rounded px-2 py-1 text-[9px] transition ${
                  playbackSpeed === speed
                    ? "bg-purple-500/20 text-purple-300"
                    : "text-gray-500 hover:text-white"
                }`}
              >
                {speed}×
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* FOOTER */}
      <div className="flex shrink-0 justify-between border-t border-[#202020] px-3 py-2 font-mono text-[9px] text-gray-600">
        <span>DATA: FASTF1 TELEMETRY</span>
        <span>{geometry.pointCount} TRACK POINTS</span>
      </div>
    </div>
  );
}
