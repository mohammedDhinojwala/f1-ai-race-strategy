
"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000"
).replace(/\/$/, "");

const VIEW_WIDTH = 1000;
const VIEW_HEIGHT = 650;
const PADDING = 75;

function createSmoothPath(points) {
  if (points.length < 3) return "";

  let path = `M ${points[0].x} ${points[0].y}`;
  const count = points.length;

  for (let i = 0; i < count; i++) {
    const p0 = points[(i - 1 + count) % count];
    const p1 = points[i];
    const p2 = points[(i + 1) % count];
    const p3 = points[(i + 2) % count];

    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;

    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;

    path += ` C ${c1x} ${c1y}, ${c2x} ${c2y}, ${p2.x} ${p2.y}`;
  }

  return path + " Z";
}

function buildCircuitGeometry(data) {
  if (!Array.isArray(data?.x) || !Array.isArray(data?.y)) {
    return null;
  }

  const rawPoints = data.x
    .map((x, index) => ({
      x: Number(x),
      y: Number(data.y[index]),
    }))
    .filter(
      (point) =>
        Number.isFinite(point.x) &&
        Number.isFinite(point.y)
    );

  if (rawPoints.length < 3) return null;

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

  const points = rawPoints.map((point) => ({
    x: offsetX + (point.x - minX) * scale,
    y: VIEW_HEIGHT - offsetY - (point.y - minY) * scale,
  }));

  const start = points[0];
  const next = points[1];

  const dx = next.x - start.x;
  const dy = next.y - start.y;
  const length = Math.hypot(dx, dy) || 1;

  const normalX = -dy / length;
  const normalY = dx / length;

  return {
    path: createSmoothPath(points),
    startFinish: {
      x1: start.x - normalX * 22,
      y1: start.y - normalY * 22,
      x2: start.x + normalX * 22,
      y2: start.y + normalY * 22,
    },
    pointCount: points.length,
  };
}

export default function TrackMapPanel() {
  const searchParams = useSearchParams();

  // Read the selected race from the dashboard URL.
  const year = Number(searchParams.get("year"));
  const roundNumber = Number(searchParams.get("round"));
  const raceName = searchParams.get("race") || "SELECTED RACE";

  const [circuitData, setCircuitData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadCircuit() {
      setCircuitData(null);
      setError("");

      if (
        !Number.isInteger(year) ||
        !Number.isInteger(roundNumber) ||
        year < 1950 ||
        roundNumber < 1
      ) {
        setError("Selected race year or round is missing.");
        setLoading(false);
        return;
      }

      setLoading(true);

      try {
        const response = await fetch(
          `${API_URL}/api/circuit/${year}/${roundNumber}/map`,
          {
            signal: controller.signal,
            cache: "no-store",
          }
        );

        if (!response.ok) {
          throw new Error(`Backend returned ${response.status}`);
        }

        const data = await response.json();

        if (data.available === false) {
          throw new Error("Circuit geometry is unavailable.");
        }

        setCircuitData(data);
      } catch (err) {
        if (err.name !== "AbortError") {
          setError(err.message || "Unable to load circuit.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadCircuit();

    return () => controller.abort();
  }, [year, roundNumber]);

  const geometry = useMemo(
    () => buildCircuitGeometry(circuitData),
    [circuitData]
  );

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center bg-[#080808] font-mono text-xs text-gray-500">
        LOADING {raceName.toUpperCase()} CIRCUIT...
      </div>
    );
  }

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
        NO USABLE CIRCUIT COORDINATES
      </div>
    );
  }

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#080808]">
      <div className="flex shrink-0 items-center justify-between px-3 py-2 font-mono text-[10px] tracking-wider text-gray-500">
        <span>{raceName.toUpperCase()}</span>
        <span>
          {year} {roundNumber}
        </span>
      </div>

      <div className="min-h-0 flex-1">
        <svg
          viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
          className="h-full w-full"
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label={`${raceName} circuit map`}
        >
          <defs>
            <filter
              id="track-glow"
              x="-30%"
              y="-30%"
              width="160%"
              height="160%"
            >
              <feGaussianBlur stdDeviation="9" />
            </filter>
          </defs>

          <path
            d={geometry.path}
            fill="none"
            stroke="#777777"
            strokeWidth="34"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0.12"
            filter="url(#track-glow)"
          />

          <path
            d={geometry.path}
            fill="none"
            stroke="#292929"
            strokeWidth="25"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          <path
            d={geometry.path}
            fill="none"
            stroke="#c5c5c5"
            strokeWidth="13"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          <line
            x1={geometry.startFinish.x1}
            y1={geometry.startFinish.y1}
            x2={geometry.startFinish.x2}
            y2={geometry.startFinish.y2}
            stroke="#ffffff"
            strokeWidth="5"
          />

          <circle
            cx={(geometry.startFinish.x1 + geometry.startFinish.x2) / 2}
            cy={(geometry.startFinish.y1 + geometry.startFinish.y2) / 2}
            r="5"
            fill="#ffffff"
            stroke="#080808"
            strokeWidth="2"
          />
        </svg>
      </div>

      <div className="flex shrink-0 justify-between border-t border-[#202020] px-3 py-2 font-mono text-[9px] text-gray-600">
        <span>POSITION SOURCE: FASTF1</span>
        <span>{geometry.pointCount} TRACK POINTS</span>
      </div>
    </div>
  );
}
