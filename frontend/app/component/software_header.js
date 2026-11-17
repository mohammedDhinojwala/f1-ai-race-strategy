
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Play,
  RotateCcw,
  Plus,
} from "lucide-react";

const NAV_LINKS = [
  { label: "HOME", href: "/" },
  { label: "LIVE", href: "/live" },
  { label: "REPLAY", href: "/replay" },
  { label: "STANDINGS", href: "/standings" },
];

export default function SoftwareHeader() {
  const pathname = usePathname();
  const isDashboard = pathname === "/race";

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

  return (
    <header className="relative z-50 flex min-h-12 w-full items-center gap-5 border-b border-[#292929] bg-[#111] px-4">

      <Link href="/" className="text-lg font-black tracking-wider text-white">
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

          <button className="flex items-center gap-1 bg-red-600 px-3 py-1.5 text-[10px] font-bold text-white">
            <Play size={11} /> START RACE
          </button>

          <button className="border border-[#333] px-3 py-1.5 text-[10px] text-gray-300">
            SOFTWARE: OFF
          </button>

          <button className="border border-[#333] p-1.5 text-gray-400">
            <RotateCcw size={13} />
          </button>

          <button className="flex items-center gap-1 border border-[#333] px-3 py-1.5 text-[10px] text-gray-300">
            <Plus size={12} /> ADD
          </button>

        </div>
      )}
    </header>
  );
}
