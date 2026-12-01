
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Play,
  RotateCcw,
  Plus,
  ChevronDown,
} from "lucide-react";

const NAV_LINKS = [
  { label: "HOME", href: "/" },
  { label: "LIVE", href: "/live" },
  { label: "REPLAY", href: "/replay" },
  { label: "STANDINGS", href: "/standings" },
];

const PANELS = [
  {
    id: "track",
    name: "Track Map",
    description: "Circuit map and live car positions",
  },
  {
    id: "timing",
    name: "Timing Tower",
    description: "Driver positions, gaps and lap times",
  },
  {
    id: "comms",
    name: "Software Comms",
    description: "Race intelligence and strategy communication",
  },
  {
    id: "laps",
    name: "Lap Times",
    description: "Lap-by-lap performance analysis",
  },
  {
    id: "sectors",
    name: "Sector Times",
    description: "Sector-by-sector performance analysis",
  },
  {
    id: "stint",
    name: "Stint Summary",
    description: "Driver tyre stint analysis",
  },
  {
    id: "tyre",
    name: "Tyre Degradation",
    description: "Tyre performance and degradation",
  },
  {
    id: "tyre_strategy",
    name: "Tyre Strategy",
    description: "Race tyre strategy and compound selection",
  },
  {
    id: "gap",
    name: "Gap Chart",
    description: "Gap to cars ahead and behind",
  },
  {
    id: "weather",
    name: "Weather Forecast",
    description: "Track conditions and weather data",
  },
  {
    id: "dirty_air",
    name: "Dirty Air",
    description: "Aerodynamic performance and following distance",
  },
  {
    id: "undercut",
    name: "Undercut Window",
    description: "Potential undercut opportunities",
  },
];

export default function SoftwareHeader() {
  const pathname = usePathname();
  const isDashboard = pathname === "/race";

  const [raceStarted, setRaceStarted] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const [raceDetails, setRaceDetails] = useState({
    race: "RACE SESSION",
    year: "",
    driver: "DRIVER",
  });

  useEffect(() => {
    if (!isDashboard) return;

    const params = new URLSearchParams(window.location.search);

    setRaceDetails({
      race: params.get("race") || "RACE SESSION",
      year: params.get("year") || "",
      driver: params.get("driver") || "DRIVER",
    });
  }, [isDashboard]);

  const handleReset = () => {
    window.dispatchEvent(new Event("software:reset-layout"));
    setMenuOpen(false);
  };

  const handleAddPanel = (panel) => {
    window.dispatchEvent(
      new CustomEvent("software:add-panel", {
        detail: panel,
      })
    );

    setMenuOpen(false);
  };

  return (
    <header className="relative z-50 flex min-h-12 w-full items-center gap-5 border-b border-[#292929] bg-[#111] px-4">
      <Link
        href="/"
        className="text-lg font-black tracking-wider text-white"
      >
        SOFTWARE
      </Link>

      <span className="rounded bg-red-500/20 px-1.5 py-0.5 text-[9px] font-bold text-red-500">
        BETA
      </span>

      <nav className="flex items-center gap-4">
        {NAV_LINKS.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className={`text-[11px] font-medium tracking-wide ${
              pathname === link.href
                ? "text-red-500"
                : "text-gray-400 hover:text-white"
            }`}
          >
            {link.label}
          </Link>
        ))}
      </nav>

      {isDashboard && (
        <div className="ml-auto flex items-center gap-2">
          <span className="text-[10px] font-semibold text-white">
            {raceDetails.race} · {raceDetails.year}
          </span>

          <span className="border border-red-500/30 bg-red-500/10 px-2 py-1 text-[10px] text-red-400">
            SOFTWARE FOR {raceDetails.driver}
          </span>

          <span className="text-[10px] text-gray-300">
            LAP -- / --
          </span>

          <button
            type="button"
            onClick={() => setRaceStarted((started) => !started)}
            className={`flex items-center gap-1 px-3 py-1.5 text-[10px] font-bold text-white ${
              raceStarted ? "bg-green-700" : "bg-red-600"
            }`}
          >
            <Play size={11} />
            {raceStarted ? "RACE STARTED" : "START RACE"}
          </button>

          <button
            type="button"
            className="border border-[#333] px-3 py-1.5 text-[10px] text-gray-300"
          >
            SOFTWARE: OFF
          </button>

          <button
            type="button"
            onClick={handleReset}
            title="Reset dashboard layout"
            className="border border-[#333] p-1.5 text-gray-400 hover:border-gray-500 hover:text-white"
          >
            <RotateCcw size={13} />
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
              className="flex items-center gap-1 border border-[#333] px-3 py-1.5 text-[10px] text-gray-300 hover:border-gray-500 hover:text-white"
            >
              <Plus size={12} />
              ADD
              <ChevronDown size={11} />
            </button>

            {menuOpen && (
              <div className="absolute right-0 top-full z-[100] mt-2 max-h-[70vh] w-72 overflow-y-auto border border-[#333] bg-[#111] p-2 shadow-xl">
                <div className="px-2 py-2 text-[9px] font-bold tracking-widest text-gray-500">
                  AVAILABLE PANELS
                </div>

                {PANELS.map((panel) => (
                  <button
                    type="button"
                    key={panel.id}
                    onClick={() => handleAddPanel(panel)}
                    className="block w-full border-b border-[#222] px-2 py-3 text-left hover:bg-[#202020]"
                  >
                    <div className="text-xs font-semibold text-gray-200">
                      {panel.name}
                    </div>

                    <div className="mt-1 text-[10px] text-gray-500">
                      {panel.description}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
