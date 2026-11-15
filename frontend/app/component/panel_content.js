"use client";

const panels = {
  track: {
    title: "TRACK MAP",
    description: "Circuit map and live car positions",
  },
  timing: {
    title: "TIMING TOWER",
    description: "Driver positions, gaps and lap times",
  },
  comms: {
    title: "ARIS COMMS",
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
    <div className="h-full w-full bg-[#0b0b0b] p-4">
      <div className="text-[10px] font-mono tracking-[0.2em] text-gray-600 mb-3">
        ARIS // {panel.title}
      </div>

      <div className="text-sm text-gray-300 font-semibold">
        {panel.title}
      </div>

      <p className="text-xs text-gray-600 mt-2">
        {panel.description}
      </p>
    </div>
  );
}