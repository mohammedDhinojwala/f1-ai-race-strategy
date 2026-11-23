
"use client";

import TrackMapPanel from "./track_map_panel";

const panels = {
  track: {
    title: "TRACK MAP",
    description: "Circuit map and car positions",
  },
  timing: {
    title: "TIMING TOWER",
    description: "Driver positions, gaps and lap times",
  },
  comms: {
    title: "SOFTWARE COMMS",
    description: "Race intelligence and strategy communication",
  },
  laps: {
    title: "LAP TIMES",
    description: "Lap-by-lap performance analysis",
  },
  undercut: {
    title: "UNDERCUT WINDOW",
    description: "Potential undercut opportunities",
  },
  tyre: {
    title: "TYRE DEGRADATION",
    description: "Tyre performance and degradation",
  },
  gap: {
    title: "GAP CHART",
    description: "Gap to cars ahead and behind",
  },
};

export default function PanelContent({ panelId }) {
  const panel = panels[panelId];

  if (!panel) return null;

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#0b0b0b] p-4">
      <div className="mb-3 font-mono text-[10px] tracking-[0.2em] text-gray-600">
        SOFTWARE // {panel.title}
      </div>

      {panelId === "track" ? (
        <div className="min-h-0 flex-1">
          <TrackMapPanel />
        </div>
      ) : (
        <>
          <div className="text-sm font-semibold text-gray-300">
            {panel.title}
          </div>

          <p className="mt-2 text-xs text-gray-600">
            {panel.description}
          </p>
        </>
      )}
    </div>
  );
}

