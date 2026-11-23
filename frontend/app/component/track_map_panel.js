
"use client";

import { useEffect, useMemo, useState } from "react";

const API_URL = "http://127.0.0.1:8000";

export default function TrackMapPanel() {
  const [raceData, setRaceData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function loadRaceData() {
      try {
        const response = await fetch(
          `${API_URL}/api/replay/session/9472`
        );

        if (!response.ok) {
          throw new Error(`Backend returned ${response.status}`);
        }

        const data = await response.json();

        if (!cancelled) {
          setRaceData(data);
          setError("");
        }
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadRaceData();

    return () => {
      cancelled = true;
    };
  }, []);

  const map = useMemo(() => {
    if (!raceData?.locations?.length) return null;

    const drivers = raceData.drivers || [];
    const locations = raceData.locations;

    // Group GPS samples by driver.
    const grouped = {};

    for (const point of locations) {
      if (point.x == null || point.y == null) continue;

      const number = point.driver_number;

      if (!grouped[number]) grouped[number] = [];

      grouped[number].push(point);
    }

    // Sort each driver's GPS samples chronologically.
    Object.values(grouped).forEach((points) => {
      points.sort(
        (a, b) => new Date(a.date) - new Date(b.date)
      );
    });

    // Use the driver with the most GPS samples for the track outline.
    const outline = Object.values(grouped).sort(
      (a, b) => b.length - a.length
    )[0];

    if (!outline || outline.length < 2) return null;

    const allPoints = Object.values(grouped).flat();

    const minX = Math.min(...allPoints.map((p) => p.x));
    const maxX = Math.max(...allPoints.map((p) => p.x));
    const minY = Math.min(...allPoints.map((p) => p.y));
    const maxY = Math.max(...allPoints.map((p) => p.y));

    const width = 900;
    const height = 600;
    const padding = 50;

    const scaleX = (width - padding * 2) / (maxX - minX || 1);
    const scaleY = (height - padding * 2) / (maxY - minY || 1);
    const scale = Math.min(scaleX, scaleY);

    const transform = (point) => ({
      x: padding + (point.x - minX) * scale,
      y: height - padding - (point.y - minY) * scale,
    });

    const trackPath = outline
      .map((point, index) => {
        const position = transform(point);

        return `${index === 0 ? "M" : "L"} ${position.x} ${position.y}`;
      })
      .join(" ");

    const cars = Object.entries(grouped).map(
      ([number, points]) => {
        const latest = points[points.length - 1];
        const position = transform(latest);

        const driver = drivers.find(
          (item) => item.driver_number === Number(number)
        );

        return {
          number,
          ...position,
          name: driver?.name_acronym || number,
          color: driver?.team_colour
            ? `#${driver.team_colour}`
            : "#ffffff",
        };
      }
    );

    return { trackPath, cars };
  }, [raceData]);

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center font-mono text-xs text-gray-500">
        LOADING RACE DATA...
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 font-mono text-xs text-red-400">
        TRACK MAP ERROR: {error}
      </div>
    );
  }

  if (!map) {
    return (
      <div className="p-4 font-mono text-xs text-yellow-500">
        NO GPS POSITION DATA AVAILABLE.
      </div>
    );
  }

  return (
    <div className="flex h-full w-full flex-col">
      <div className="mb-2 flex items-center justify-between font-mono text-[10px] text-gray-500">
        <span>BAHRAIN GP // 2024</span>
        <span>{map.cars.length} DRIVERS</span>
      </div>

      <div className="min-h-0 flex-1">
        <svg
          viewBox="0 0 900 600"
          className="h-full w-full"
          preserveAspectRatio="xMidYMid meet"
        >
          <path
            d={map.trackPath}
            fill="none"
            stroke="#555555"
            strokeWidth="13"
            strokeLinejoin="round"
            strokeLinecap="round"
          />

          <path
            d={map.trackPath}
            fill="none"
            stroke="#d1d5db"
            strokeWidth="2"
            strokeLinejoin="round"
          />

          {map.cars.map((car) => (
            <g key={car.number}>
              <circle
                cx={car.x}
                cy={car.y}
                r="9"
                fill={car.color}
                stroke="#ffffff"
                strokeWidth="2"
              />
              <text
                x={car.x}
                y={car.y - 15}
                fill="#ffffff"
                fontSize="12"
                textAnchor="middle"
                fontWeight="bold"
              >
                {car.name}
              </text>
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}
